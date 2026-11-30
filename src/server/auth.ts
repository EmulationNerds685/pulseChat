import type { PrismaClient } from "@prisma/client";
import type { Socket } from "socket.io";
import type { AuthenticatedUser } from "../types/chat";

export type SocketAuthenticator = (
  socket: Socket
) => Promise<AuthenticatedUser | null>;

const SESSION_COOKIE_NAMES = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
];

export function parseCookieHeader(
  cookieHeader: string | undefined
): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
}

export function extractSessionToken(
  cookieHeader: string | undefined
): string | undefined {
  const cookies = parseCookieHeader(cookieHeader);
  for (const name of SESSION_COOKIE_NAMES) {
    if (cookies[name]) return cookies[name];
  }
  return undefined;
}

export function createPrismaSocketAuthenticator(
  prisma: PrismaClient
): SocketAuthenticator {
  return async (socket) => {
    const token = extractSessionToken(socket.handshake.headers.cookie);
    if (!token) return null;

    const session = await prisma.session.findUnique({
      where: { sessionToken: token },
      include: { user: true },
    });

    if (!session || session.expires <= new Date()) {
      return null;
    }

    const fallbackName =
      session.user.name?.trim() ||
      session.user.email?.split("@")[0] ||
      "User";

    return {
      id: session.user.id,
      username: fallbackName.slice(0, 24),
      avatarColor: session.user.avatarColor || "#6366f1",
      avatarMode: session.user.avatarMode ?? "PHOTO",
      readReceipts: session.user.readReceipts ?? true,
      email: session.user.email,
      image: session.user.image,
      lastRoomId: session.user.lastRoomId,
    };
  };
}
