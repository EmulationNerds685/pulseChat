import type { PrismaClient } from "@prisma/client";
import type {
  ChatMessage,
  OnlineUser,
  RoomCounts,
  RoomSummary,
  TypingUser,
  UserRecord,
} from "../types/chat";
import { InMemoryPresenceStore, type ChatPresenceStore } from "./presence";
import {
  HISTORY_PAGE_SIZE,
  type ChatStateStore,
  type RoomHistoryPage,
} from "./state";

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
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return msg;

    const saved = await this.prisma.message.create({
      data: {
        roomId: room.id,
        userId: msg.userId ?? null,
        senderName: msg.sender,
        senderAvatarColor: msg.avatarColor ?? null,
        content: msg.content,
        type: msg.type,
        createdAt: new Date(msg.timestamp),
      },
    });

    return {
      id: saved.id,
      type: saved.type === "system" ? "system" : "message",
      sender: saved.senderName,
      senderId: msg.senderId,
      userId: saved.userId ?? undefined,
      avatarColor: saved.senderAvatarColor ?? undefined,
      avatarImage: msg.avatarImage ?? null,
      avatarMode: msg.avatarMode ?? "PHOTO",
      content: saved.content,
      roomId,
      timestamp: saved.createdAt.toISOString(),
    };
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
      avatarColor: row.senderAvatarColor ?? undefined,
      avatarImage: row.user?.image ?? null,
      avatarMode: row.user?.avatarMode ?? "PHOTO",
      content: row.content,
      roomId,
      timestamp: row.createdAt.toISOString(),
    }));

    const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;
    return { messages, hasMore, nextCursor };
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
