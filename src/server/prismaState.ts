import type { PrismaClient } from "@prisma/client";
import type {
  ChatMessage,
  OnlineUser,
  RoomCounts,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
  RoomUnreadCount,
  TypingUser,
  UserRecord,
} from "../types/chat";
import { InMemoryPresenceStore, type ChatPresenceStore } from "./presence";
import {
  HISTORY_PAGE_SIZE,
  type ChatStateStore,
  type MarkReadResult,
  type RoomHistoryPage,
} from "./state";

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export class PrismaChatStateStore implements ChatStateStore {
  private readonly prisma: PrismaClient;
  private readonly presence: ChatPresenceStore;

  constructor(
    prisma: PrismaClient,
    presence: ChatPresenceStore = new InMemoryPresenceStore()
  ) {
    this.prisma = prisma;
    this.presence = presence;
  }

  async hasRoom(roomId: string): Promise<boolean> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    return room !== null;
  }

  async getRoomMeta(
    roomId: string
  ): Promise<Omit<RoomSummary, "userCount"> | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: {
        slug: true,
        name: true,
        description: true,
        isPrivate: true,
        ownerId: true,
      },
    });
    if (!room) return null;
    return {
      id: room.slug,
      name: room.name,
      description: room.description,
      isPrivate: room.isPrivate,
      ownerId: room.ownerId,
    };
  }

  async createRoom(room: {
    id: string;
    name: string;
    description: string;
    isPrivate?: boolean;
    ownerId?: string | null;
  }): Promise<RoomSummary> {
    const isPrivate = Boolean(room.isPrivate);
    const ownerId = room.ownerId ?? null;
    const created = await this.prisma.room.create({
      data: {
        slug: room.id,
        name: room.name,
        description: room.description,
        isPrivate,
        ownerId,
        ...(ownerId
          ? {
              memberships: {
                create: {
                  userId: ownerId,
                  role: "owner",
                },
              },
            }
          : {}),
      },
    });
    return {
      id: created.slug,
      name: created.name,
      description: created.description,
      isPrivate: created.isPrivate,
      ownerId: created.ownerId,
      userCount: 0,
    };
  }

  async updateRoom(
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ): Promise<RoomSummary | null> {
    const existing = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!existing) return null;

    const updated = await this.prisma.room.update({
      where: { id: existing.id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined
          ? { description: updates.description }
          : {}),
        ...(updates.isPrivate !== undefined
          ? { isPrivate: updates.isPrivate }
          : {}),
      },
    });

    return {
      id: updated.slug,
      name: updated.name,
      description: updated.description,
      isPrivate: updated.isPrivate,
      ownerId: updated.ownerId,
      userCount: await this.presence.getRoomUserCount(updated.slug),
    };
  }

  async deleteRoom(roomId: string): Promise<boolean> {
    const result = await this.prisma.room.deleteMany({
      where: { slug: roomId },
    });
    await this.presence.clearRoomTyping(roomId);
    return result.count > 0;
  }

  async addMember(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return;

    await this.prisma.membership.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      update: { role },
      create: { userId, roomId: room.id, role },
    });
  }

  async ensureMembership(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return;

    await this.prisma.membership.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      update: {},
      create: { userId, roomId: room.id, role, lastReadAt: new Date() },
    });
  }

  async canAccessRoom(roomId: string, userId: string): Promise<boolean> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isPrivate: true, ownerId: true },
    });
    if (!room) return false;
    if (!room.isPrivate) return true;
    if (room.ownerId === userId) return true;

    const membership = await this.prisma.membership.findUnique({
      where: { userId_roomId: { userId, roomId: room.id } },
      select: { id: true },
    });
    return membership !== null;
  }

  async getRoomMemberUserIds(roomId: string): Promise<string[]> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return [];

    const rows = await this.prisma.membership.findMany({
      where: { roomId: room.id },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  async searchRoomMembers(
    roomId: string,
    query: string,
    limit: number
  ): Promise<RoomMemberSummary[]> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isPrivate: true },
    });
    if (!room) return [];

    const prefix = query.trim();

    if (room.isPrivate) {
      const memberships = await this.prisma.membership.findMany({
        where: {
          roomId: room.id,
          ...(prefix
            ? {
                user: {
                  name: { startsWith: prefix, mode: "insensitive" },
                },
              }
            : {}),
        },
        take: limit,
        select: {
          user: {
            select: {
              id: true,
              name: true,
              avatarColor: true,
              image: true,
              avatarMode: true,
            },
          },
        },
      });

      return memberships.map((m) => ({
        userId: m.user.id,
        username: m.user.name?.trim() || "User",
        avatarColor: m.user.avatarColor || "#6366f1",
        avatarImage: m.user.image ?? null,
        avatarMode: m.user.avatarMode ?? "PHOTO",
      }));
    }

    const users = await this.prisma.user.findMany({
      where: prefix
        ? {
            name: { startsWith: prefix, mode: "insensitive" },
          }
        : undefined,
      take: limit,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        avatarColor: true,
        image: true,
        avatarMode: true,
      },
    });

    return users.map((u) => ({
      userId: u.id,
      username: u.name?.trim() || "User",
      avatarColor: u.avatarColor || "#6366f1",
      avatarImage: u.image ?? null,
      avatarMode: u.avatarMode ?? "PHOTO",
    }));
  }

  getUsersInRoom(roomId: string): Promise<OnlineUser[]> {
    return this.presence.getUsersInRoom(roomId);
  }

  async getRoomsForUser(userId: string): Promise<RoomSummary[]> {
    const rooms = await this.prisma.room.findMany({
      where: {
        OR: [
          { isPrivate: false },
          { ownerId: userId },
          { memberships: { some: { userId } } },
        ],
      },
      orderBy: { createdAt: "asc" },
      select: {
        slug: true,
        name: true,
        description: true,
        isPrivate: true,
        ownerId: true,
      },
    });

    return Promise.all(
      rooms.map(async (room) => ({
        id: room.slug,
        name: room.name,
        description: room.description,
        isPrivate: room.isPrivate,
        ownerId: room.ownerId,
        userCount: await this.presence.getRoomUserCount(room.slug),
      }))
    );
  }

  async getPublicRoomCounts(): Promise<RoomCounts> {
    const rooms = await this.prisma.room.findMany({
      where: { isPrivate: false },
      select: { slug: true },
    });

    const entries = await Promise.all(
      rooms.map(
        async (room) =>
          [room.slug, await this.presence.getRoomUserCount(room.slug)] as const
      )
    );

    return Object.fromEntries(entries);
  }

  async pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage> {
    const { message } = await this.pushMessageWithIdempotency(roomId, msg);
    return message;
  }

  async pushMessageWithIdempotency(
    roomId: string,
    msg: ChatMessage
  ): Promise<{ message: ChatMessage; created: boolean }> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return { message: msg, created: false };

    const mentionIds = msg.mentionedUserIds ?? [];

    try {
      const saved = await this.prisma.message.create({
        data: {
          roomId: room.id,
          userId: msg.userId ?? null,
          clientId: msg.clientId ?? null,
          senderName: msg.sender,
          senderAvatarColor: msg.avatarColor ?? null,
          content: msg.content,
          type: msg.type,
          createdAt: new Date(msg.timestamp),
          ...(mentionIds.length > 0
            ? {
                mentions: {
                  createMany: {
                    data: mentionIds.map((userId) => ({ userId })),
                    skipDuplicates: true,
                  },
                },
              }
            : {}),
        },
        include: {
          mentions: { select: { userId: true } },
        },
      });

      return {
        created: true,
        message: {
          id: saved.id,
          type: saved.type === "system" ? "system" : "message",
          sender: saved.senderName,
          senderId: msg.senderId,
          userId: saved.userId ?? undefined,
          clientId: saved.clientId ?? undefined,
          avatarColor: saved.senderAvatarColor ?? undefined,
          avatarImage: msg.avatarImage ?? null,
          avatarMode: msg.avatarMode ?? "PHOTO",
          mentionedUserIds: saved.mentions.map((m) => m.userId),
          content: saved.content,
          roomId,
          timestamp: saved.createdAt.toISOString(),
        },
      };
    } catch (err) {
      if (isUniqueConstraintError(err) && msg.userId && msg.clientId) {
        const existing = await this.prisma.message.findUnique({
          where: {
            userId_clientId: {
              userId: msg.userId,
              clientId: msg.clientId,
            },
          },
          include: {
            mentions: { select: { userId: true } },
            user: { select: { image: true, avatarMode: true } },
          },
        });
        if (existing) {
          return {
            created: false,
            message: {
              id: existing.id,
              type: existing.type === "system" ? "system" : "message",
              sender: existing.senderName,
              senderId: msg.senderId,
              userId: existing.userId ?? undefined,
              clientId: existing.clientId ?? undefined,
              avatarColor: existing.senderAvatarColor ?? undefined,
              avatarImage: existing.user?.image ?? msg.avatarImage ?? null,
              avatarMode: existing.user?.avatarMode ?? msg.avatarMode ?? "PHOTO",
              mentionedUserIds: existing.mentions.map((m) => m.userId),
              content: existing.content,
              roomId,
              timestamp: existing.createdAt.toISOString(),
            },
          };
        }
      }
      throw err;
    }
  }

  async getRoomHistory(
    roomId: string,
    options: { limit?: number; beforeId?: string } = {}
  ): Promise<RoomHistoryPage> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) {
      return { messages: [], hasMore: false, nextCursor: null };
    }

    const limit = Math.min(
      Math.max(1, options.limit ?? HISTORY_PAGE_SIZE),
      HISTORY_PAGE_SIZE
    );

    const rows = await this.prisma.message.findMany({
      where: { roomId: room.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(options.beforeId
        ? {
            cursor: { id: options.beforeId },
            skip: 1,
          }
        : {}),
      select: {
        id: true,
        type: true,
        userId: true,
        clientId: true,
        senderName: true,
        senderAvatarColor: true,
        content: true,
        createdAt: true,
        user: {
          select: {
            image: true,
            avatarMode: true,
          },
        },
        mentions: {
          select: {
            userId: true,
          },
        },
      },
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    pageRows.reverse();

    const messages: ChatMessage[] = pageRows.map((row) => ({
      id: row.id,
      type: row.type === "system" ? "system" : "message",
      sender: row.senderName,
      userId: row.userId ?? undefined,
      clientId: row.clientId ?? undefined,
      avatarColor: row.senderAvatarColor ?? undefined,
      avatarImage: row.user?.image ?? null,
      avatarMode: row.user?.avatarMode ?? "PHOTO",
      mentionedUserIds: row.mentions.map((m) => m.userId),
      content: row.content,
      roomId,
      timestamp: row.createdAt.toISOString(),
    }));

    const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;
    return { messages, hasMore, nextCursor };
  }

  async markReadForward(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<MarkReadResult | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return null;

    const targetMsg = await this.prisma.message.findFirst({
      where: { id: messageId, roomId: room.id },
      select: { id: true, createdAt: true },
    });
    if (!targetMsg) return null;

    const membership = await this.prisma.membership.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      update: {},
      create: { userId, roomId: room.id, role: "member", lastReadAt: new Date() },
      include: {
        lastReadMessage: { select: { id: true, createdAt: true } },
      },
    });

    if (membership.lastReadMessage) {
      const currMs = membership.lastReadMessage.createdAt.getTime();
      const targetMs = targetMsg.createdAt.getTime();
      const isForward =
        targetMs > currMs ||
        (targetMs === currMs && targetMsg.id > membership.lastReadMessage.id);

      if (!isForward) {
        return {
          updated: false,
          lastReadMessageId: membership.lastReadMessage.id,
          readAt: membership.lastReadAt.toISOString(),
        };
      }
    }

    const now = new Date();
    const nextReadAt =
      targetMsg.createdAt.getTime() > now.getTime() ? targetMsg.createdAt : now;

    const updated = await this.prisma.membership.update({
      where: { id: membership.id },
      data: {
        lastReadMessageId: targetMsg.id,
        lastReadAt:
          nextReadAt.getTime() > membership.lastReadAt.getTime()
            ? nextReadAt
            : membership.lastReadAt,
      },
      select: {
        lastReadMessageId: true,
        lastReadAt: true,
      },
    });

    return {
      updated: true,
      lastReadMessageId: updated.lastReadMessageId ?? targetMsg.id,
      readAt: updated.lastReadAt.toISOString(),
    };
  }

  async markAllRoomsRead(userId: string): Promise<void> {
    const now = new Date();
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: { id: true, roomId: true },
    });

    await Promise.all(
      memberships.map(async (m) => {
        const latest = await this.prisma.message.findFirst({
          where: { roomId: m.roomId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { id: true },
        });
        await this.prisma.membership.update({
          where: { id: m.id },
          data: {
            lastReadAt: now,
            ...(latest ? { lastReadMessageId: latest.id } : {}),
          },
        });
      })
    );
  }

  async getUnreadCountsForUser(userId: string): Promise<RoomUnreadCount[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{ room_slug: string; unread: bigint; mentions: bigint }>
    >`
      SELECT
        r."slug" AS room_slug,
        COUNT(m."id") AS unread,
        COUNT(mm."id") AS mentions
      FROM "Membership" mem
      INNER JOIN "Room" r ON r."id" = mem."roomId"
      LEFT JOIN "Message" lrm ON lrm."id" = mem."lastReadMessageId"
      LEFT JOIN "Message" m
        ON m."roomId" = mem."roomId"
        AND m."type" = 'message'
        AND (m."userId" IS NULL OR m."userId" <> ${userId})
        AND (
          (lrm."id" IS NOT NULL AND (m."createdAt" > lrm."createdAt" OR (m."createdAt" = lrm."createdAt" AND m."id" > lrm."id")))
          OR (lrm."id" IS NULL AND m."createdAt" > mem."lastReadAt")
        )
      LEFT JOIN "MessageMention" mm
        ON mm."messageId" = m."id"
        AND mm."userId" = ${userId}
      WHERE mem."userId" = ${userId}
      GROUP BY r."slug"
    `;

    return rows.map((row) => ({
      roomId: row.room_slug,
      unread: Number(row.unread),
      mentions: Number(row.mentions),
    }));
  }

  async getUserLastReadMessageId(
    roomId: string,
    userId: string
  ): Promise<string | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return null;

    const membership = await this.prisma.membership.findUnique({
      where: { userId_roomId: { userId, roomId: room.id } },
      select: { lastReadMessageId: true },
    });
    return membership?.lastReadMessageId ?? null;
  }

  async getRoomReadStates(
    roomId: string,
    requesterId: string,
    requesterReadReceipts: boolean
  ): Promise<RoomReadState[]> {
    if (!requesterReadReceipts) return [];

    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return [];

    const rows = await this.prisma.membership.findMany({
      where: {
        roomId: room.id,
        userId: { not: requesterId },
        lastReadMessageId: { not: null },
        user: { readReceipts: true },
      },
      select: {
        userId: true,
        lastReadMessageId: true,
        lastReadAt: true,
        user: {
          select: {
            name: true,
            avatarColor: true,
            image: true,
            avatarMode: true,
          },
        },
      },
    });

    return rows
      .filter((r): r is typeof r & { lastReadMessageId: string } =>
        Boolean(r.lastReadMessageId)
      )
      .map((r) => ({
        userId: r.userId,
        username: r.user.name?.trim() || "User",
        avatarColor: r.user.avatarColor || "#6366f1",
        avatarImage: r.user.image ?? null,
        avatarMode: r.user.avatarMode ?? "PHOTO",
        lastReadMessageId: r.lastReadMessageId,
        readAt: r.lastReadAt.toISOString(),
      }));
  }

  async setUserLastRoom(userId: string, roomId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { lastRoomId: roomId },
    });
  }

  async getUserLastRoom(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { lastRoomId: true },
    });
    return user?.lastRoomId ?? null;
  }

  getUser(socketId: string): Promise<UserRecord | undefined> {
    return this.presence.getUser(socketId);
  }

  setUser(user: UserRecord): Promise<void> {
    return this.presence.setUser(user);
  }

  deleteUser(socketId: string): Promise<void> {
    return this.presence.deleteUser(socketId);
  }

  refreshUserPresence(socketId: string): Promise<void> {
    return this.presence.refreshUserPresence(socketId);
  }

  setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean> {
    return this.presence.setTyping(roomId, socketId, username);
  }

  clearTyping(roomId: string, socketId: string): Promise<boolean> {
    return this.presence.clearTyping(roomId, socketId);
  }

  getTypingUsers(roomId: string): Promise<TypingUser[]> {
    return this.presence.getTypingUsers(roomId);
  }
}
