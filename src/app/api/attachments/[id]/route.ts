import { auth } from "@/auth";
import { handleAttachmentDelivery } from "@/server/attachmentDelivery";
import { getPrismaClient } from "@/server/db";
import { getStorageProviderFromEnv } from "@/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT_MAX_REQUESTS = 120;
const RATE_LIMIT_WINDOW_MS = 60_000;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function consumeAttachmentRateLimit(userId: string): {
  allowed: boolean;
  retryAfterMs?: number;
} {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (entry.resetAt <= now) rateBuckets.delete(key);
    }
  }
  const existing = rateBuckets.get(userId);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    return {
      allowed: false,
      retryAfterMs: Math.max(1000, existing.resetAt - now),
    };
  }
  existing.count += 1;
  return { allowed: true };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params;
  const prisma = getPrismaClient();

  return handleAttachmentDelivery(request, id, {
    getSessionUserId: async () => {
      const session = await auth();
      return session?.user?.id ?? null;
    },
    consumeRateLimit: async (userId) => consumeAttachmentRateLimit(userId),
    getStorageProvider: () => getStorageProviderFromEnv(),
    loadAttachment: async (attachmentId) => {
      const row = await prisma.attachment.findUnique({
        where: { id: attachmentId },
        select: {
          id: true,
          key: true,
          fileName: true,
          mime: true,
          size: true,
          status: true,
          messageId: true,
          message: { select: { deletedAt: true } },
          room: { select: { slug: true, isPrivate: true, isDirect: true } },
        },
      });
      if (!row) return null;
      return {
        id: row.id,
        key: row.key,
        fileName: row.fileName,
        mime: row.mime,
        size: row.size,
        status: row.status,
        messageId: row.messageId,
        messageDeletedAt: row.message?.deletedAt ?? null,
        room: {
          slug: row.room.slug,
          isPrivate: row.room.isPrivate,
          isDirect: row.room.isDirect,
        },
      };
    },
    canAccessRoom: async (roomSlug, userId) => {
      const room = await prisma.room.findUnique({
        where: { slug: roomSlug },
        select: { id: true, isPrivate: true, isDirect: true, ownerId: true },
      });
      if (!room) return false;
      if (room.isDirect) {
        const membership = await prisma.membership.findUnique({
          where: { userId_roomId: { userId, roomId: room.id } },
          select: { id: true },
        });
        return membership !== null;
      }
      if (!room.isPrivate) return true;
      if (room.ownerId === userId) return true;
      const membership = await prisma.membership.findUnique({
        where: { userId_roomId: { userId, roomId: room.id } },
        select: { id: true },
      });
      return membership !== null;
    },
  });
}
