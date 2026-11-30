import type {
  AuthenticatedUser,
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

export interface RoomRecord {
  id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  ownerId: string | null;
  messages: ChatMessage[];
}

export interface RoomHistoryPage {
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface MarkReadResult {
  updated: boolean;
  lastReadMessageId: string;
  readAt: string;
}

export interface ChatStateStore {
  registerUserProfile?(user: AuthenticatedUser): void;
  hasRoom(roomId: string): Promise<boolean>;
  getRoomMeta(roomId: string): Promise<Omit<RoomSummary, "userCount"> | null>;
  createRoom(room: {
    id: string;
    name: string;
    description: string;
    isPrivate?: boolean;
    ownerId?: string | null;
  }): Promise<RoomSummary>;
  updateRoom(
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ): Promise<RoomSummary | null>;
  deleteRoom(roomId: string): Promise<boolean>;
  addMember(roomId: string, userId: string, role?: string): Promise<void>;
  ensureMembership(roomId: string, userId: string, role?: string): Promise<void>;
  canAccessRoom(roomId: string, userId: string): Promise<boolean>;
  getRoomMemberUserIds(roomId: string): Promise<string[]>;
  searchRoomMembers(
    roomId: string,
    query: string,
    limit: number
  ): Promise<RoomMemberSummary[]>;
  getRoomsForUser(userId: string): Promise<RoomSummary[]>;
  getPublicRoomCounts(): Promise<RoomCounts>;
  pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage>;
  pushMessageWithIdempotency(
    roomId: string,
    msg: ChatMessage
  ): Promise<{ message: ChatMessage; created: boolean }>;
  getRoomHistory(
    roomId: string,
    options?: { limit?: number; beforeId?: string }
  ): Promise<RoomHistoryPage>;

  markReadForward(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<MarkReadResult | null>;
  markAllRoomsRead(userId: string): Promise<void>;
  getUnreadCountsForUser(userId: string): Promise<RoomUnreadCount[]>;
  getUserLastReadMessageId(
    roomId: string,
    userId: string
  ): Promise<string | null>;
  getRoomReadStates(
    roomId: string,
    requesterId: string,
    requesterReadReceipts: boolean
  ): Promise<RoomReadState[]>;

  setUserLastRoom(userId: string, roomId: string): Promise<void>;
  getUserLastRoom(userId: string): Promise<string | null>;

  getUser(socketId: string): Promise<UserRecord | undefined>;
  setUser(user: UserRecord): Promise<void>;
  deleteUser(socketId: string): Promise<void>;
  refreshUserPresence(socketId: string): Promise<void>;
  getUsersInRoom(roomId: string): Promise<OnlineUser[]>;

  setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean>;
  clearTyping(roomId: string, socketId: string): Promise<boolean>;
  getTypingUsers(roomId: string): Promise<TypingUser[]>;
}

export const HISTORY_PAGE_SIZE = 50;

export const DEFAULT_ROOMS: ReadonlyArray<{
  id: string;
  name: string;
  description: string;
}> = [
  {
    id: "general",
    name: "general",
    description: "Main lobby for everyone",
  },
  {
    id: "tech",
    name: "tech",
    description: "WebSockets, Next.js, and code talk",
  },
  {
    id: "design",
    name: "design",
    description: "UI, UX, and visual craft",
  },
  {
    id: "random",
    name: "random",
    description: "Off-topic banter and quick thoughts",
  },
];

interface InMemoryMembership {
  role: string;
  lastReadAt: Date;
  lastReadMessageId: string | null;
}

export class InMemoryChatStateStore implements ChatStateStore {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly memberships = new Map<
    string,
    Map<string, InMemoryMembership>
  >();
  private readonly userProfiles = new Map<string, AuthenticatedUser>();
  private readonly messagesByClientKey = new Map<string, ChatMessage>();
  private readonly lastRoomByUser = new Map<string, string>();
  private readonly presence: ChatPresenceStore;

  constructor(presence: ChatPresenceStore = new InMemoryPresenceStore()) {
    this.presence = presence;
    for (const r of DEFAULT_ROOMS) {
      this.rooms.set(r.id, {
        ...r,
        isPrivate: false,
        ownerId: null,
        messages: [],
      });
    }
  }

  registerUserProfile(user: AuthenticatedUser): void {
    this.userProfiles.set(user.id, { ...user });
  }

  async hasRoom(roomId: string): Promise<boolean> {
    return this.rooms.has(roomId);
  }

  async getRoomMeta(
    roomId: string
  ): Promise<Omit<RoomSummary, "userCount"> | null> {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return {
      id: room.id,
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
    const newRoom: RoomRecord = {
      id: room.id,
      name: room.name,
      description: room.description,
      isPrivate,
      ownerId,
      messages: [],
    };
    this.rooms.set(room.id, newRoom);
    if (ownerId) {
      await this.addMember(room.id, ownerId, "owner");
    }
    return {
      id: newRoom.id,
      name: newRoom.name,
      description: newRoom.description,
      isPrivate: newRoom.isPrivate,
      ownerId: newRoom.ownerId,
      userCount: 0,
    };
  }

  async updateRoom(
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ): Promise<RoomSummary | null> {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (updates.name !== undefined) room.name = updates.name;
    if (updates.description !== undefined)
      room.description = updates.description;
    if (updates.isPrivate !== undefined) room.isPrivate = updates.isPrivate;
    return {
      id: room.id,
      name: room.name,
      description: room.description,
      isPrivate: room.isPrivate,
      ownerId: room.ownerId,
      userCount: await this.presence.getRoomUserCount(room.id),
    };
  }

  async deleteRoom(roomId: string): Promise<boolean> {
    this.memberships.delete(roomId);
    await this.presence.clearRoomTyping(roomId);
    return this.rooms.delete(roomId);
  }

  async addMember(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    let map = this.memberships.get(roomId);
    if (!map) {
      map = new Map<string, InMemoryMembership>();
      this.memberships.set(roomId, map);
    }
    const existing = map.get(userId);
    if (existing) {
      existing.role = role;
    } else {
      map.set(userId, {
        role,
        lastReadAt: new Date(),
        lastReadMessageId: null,
      });
    }
  }

  async ensureMembership(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    let map = this.memberships.get(roomId);
    if (!map) {
      map = new Map<string, InMemoryMembership>();
      this.memberships.set(roomId, map);
    }
    if (!map.has(userId)) {
      map.set(userId, {
        role,
        lastReadAt: new Date(),
        lastReadMessageId: null,
      });
    }
  }

  async canAccessRoom(roomId: string, userId: string): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (!room.isPrivate) return true;
    if (room.ownerId === userId) return true;
    return this.memberships.get(roomId)?.has(userId) ?? false;
  }

  async getRoomMemberUserIds(roomId: string): Promise<string[]> {
    const map = this.memberships.get(roomId);
    return map ? Array.from(map.keys()) : [];
  }

  async searchRoomMembers(
    roomId: string,
    query: string,
    limit: number
  ): Promise<RoomMemberSummary[]> {
    const room = this.rooms.get(roomId);
    if (!room) return [];

    const prefix = query.trim().toLowerCase();
    const memberIds = room.isPrivate
      ? Array.from(this.memberships.get(roomId)?.keys() ?? [])
      : Array.from(
          new Set([
            ...Array.from(this.memberships.get(roomId)?.keys() ?? []),
            ...Array.from(this.userProfiles.keys()),
          ])
        );

    const results: RoomMemberSummary[] = [];
    for (const userId of memberIds) {
      const profile = this.userProfiles.get(userId);
      if (!profile) continue;
      if (prefix && !profile.username.toLowerCase().startsWith(prefix)) {
        continue;
      }
      results.push({
        userId: profile.id,
        username: profile.username,
        avatarColor: profile.avatarColor,
        avatarImage: profile.image ?? null,
        avatarMode: profile.avatarMode ?? "PHOTO",
      });
      if (results.length >= limit) break;
    }

    return results;
  }

  getUsersInRoom(roomId: string): Promise<OnlineUser[]> {
    return this.presence.getUsersInRoom(roomId);
  }

  async getRoomsForUser(userId: string): Promise<RoomSummary[]> {
    const summary: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (await this.canAccessRoom(room.id, userId)) {
        summary.push({
          id: room.id,
          name: room.name,
          description: room.description,
          isPrivate: room.isPrivate,
          ownerId: room.ownerId,
          userCount: await this.presence.getRoomUserCount(room.id),
        });
      }
    }
    return summary;
  }

  async getPublicRoomCounts(): Promise<RoomCounts> {
    const counts: RoomCounts = {};
    for (const room of this.rooms.values()) {
      if (!room.isPrivate) {
        counts[room.id] = await this.presence.getRoomUserCount(room.id);
      }
    }
    return counts;
  }

  async pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage> {
    const { message } = await this.pushMessageWithIdempotency(roomId, msg);
    return message;
  }

  async pushMessageWithIdempotency(
    roomId: string,
    msg: ChatMessage
  ): Promise<{ message: ChatMessage; created: boolean }> {
    const room = this.rooms.get(roomId);
    if (!room) return { message: msg, created: false };

    if (msg.userId && msg.clientId) {
      const clientKey = `${msg.userId}:${msg.clientId}`;
      const existing = this.messagesByClientKey.get(clientKey);
      if (existing) {
        return { message: existing, created: false };
      }
      room.messages.push(msg);
      this.messagesByClientKey.set(clientKey, msg);
      return { message: msg, created: true };
    }

    room.messages.push(msg);
    return { message: msg, created: true };
  }

  async getRoomHistory(
    roomId: string,
    options: { limit?: number; beforeId?: string } = {}
  ): Promise<RoomHistoryPage> {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { messages: [], hasMore: false, nextCursor: null };
    }

    const limit = Math.min(
      Math.max(1, options.limit ?? HISTORY_PAGE_SIZE),
      HISTORY_PAGE_SIZE
    );
    const all = room.messages;

    let endIndex = all.length;
    if (options.beforeId) {
      const cursorIndex = all.findIndex((m) => m.id === options.beforeId);
      if (cursorIndex === -1) {
        return { messages: [], hasMore: false, nextCursor: null };
      }
      endIndex = cursorIndex;
    }

    const startIndex = Math.max(0, endIndex - limit);
    const messages = all.slice(startIndex, endIndex);
    const hasMore = startIndex > 0;
    const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;

    return { messages, hasMore, nextCursor };
  }

  async markReadForward(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<MarkReadResult | null> {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    const targetIndex = room.messages.findIndex((m) => m.id === messageId);
    if (targetIndex === -1) return null;
    const targetMsg = room.messages[targetIndex];
    const targetDate = new Date(targetMsg.timestamp);

    await this.ensureMembership(roomId, userId, "member");
    const membership = this.memberships.get(roomId)!.get(userId)!;

    if (membership.lastReadMessageId) {
      const currentIndex = room.messages.findIndex(
        (m) => m.id === membership.lastReadMessageId
      );
      if (currentIndex !== -1 && targetIndex <= currentIndex) {
        return {
          updated: false,
          lastReadMessageId: membership.lastReadMessageId,
          readAt: membership.lastReadAt.toISOString(),
        };
      }
    }

    const now = new Date();
    const nextReadAt =
      targetDate.getTime() > now.getTime() ? targetDate : now;
    membership.lastReadMessageId = targetMsg.id;
    membership.lastReadAt =
      nextReadAt.getTime() > membership.lastReadAt.getTime()
        ? nextReadAt
        : membership.lastReadAt;

    return {
      updated: true,
      lastReadMessageId: membership.lastReadMessageId,
      readAt: membership.lastReadAt.toISOString(),
    };
  }

  async markAllRoomsRead(userId: string): Promise<void> {
    const now = new Date();
    for (const [roomId, map] of this.memberships.entries()) {
      const membership = map.get(userId);
      if (!membership) continue;
      const room = this.rooms.get(roomId);
      const latest = room?.messages[room.messages.length - 1];
      if (latest) {
        membership.lastReadMessageId = latest.id;
      }
      membership.lastReadAt = now;
    }
  }

  async getUnreadCountsForUser(userId: string): Promise<RoomUnreadCount[]> {
    const counts: RoomUnreadCount[] = [];

    for (const [roomId, map] of this.memberships.entries()) {
      const membership = map.get(userId);
      if (!membership) continue;
      const room = this.rooms.get(roomId);
      if (!room) continue;

      let startIdx = 0;
      if (membership.lastReadMessageId) {
        const readIdx = room.messages.findIndex(
          (m) => m.id === membership.lastReadMessageId
        );
        if (readIdx !== -1) {
          startIdx = readIdx + 1;
        }
      }

      let unread = 0;
      let mentions = 0;
      for (let i = startIdx; i < room.messages.length; i++) {
        const msg = room.messages[i];
        if (msg.type !== "message") continue;
        if (msg.userId === userId) continue;
        if (
          !membership.lastReadMessageId &&
          new Date(msg.timestamp).getTime() <= membership.lastReadAt.getTime()
        ) {
          continue;
        }
        unread += 1;
        if (msg.mentionedUserIds?.includes(userId)) {
          mentions += 1;
        }
      }

      counts.push({ roomId, unread, mentions });
    }

    return counts;
  }

  async getUserLastReadMessageId(
    roomId: string,
    userId: string
  ): Promise<string | null> {
    return this.memberships.get(roomId)?.get(userId)?.lastReadMessageId ?? null;
  }

  async getRoomReadStates(
    roomId: string,
    requesterId: string,
    requesterReadReceipts: boolean
  ): Promise<RoomReadState[]> {
    if (!requesterReadReceipts) return [];

    const map = this.memberships.get(roomId);
    if (!map) return [];

    const states: RoomReadState[] = [];
    for (const [memberId, membership] of map.entries()) {
      if (memberId === requesterId) continue;
      if (!membership.lastReadMessageId) continue;
      const profile = this.userProfiles.get(memberId);
      if (!profile || profile.readReceipts === false) continue;

      states.push({
        userId: profile.id,
        username: profile.username,
        avatarColor: profile.avatarColor,
        avatarImage: profile.image ?? null,
        avatarMode: profile.avatarMode ?? "PHOTO",
        lastReadMessageId: membership.lastReadMessageId,
        readAt: membership.lastReadAt.toISOString(),
      });
    }

    return states;
  }

  async setUserLastRoom(userId: string, roomId: string): Promise<void> {
    this.lastRoomByUser.set(userId, roomId);
  }

  async getUserLastRoom(userId: string): Promise<string | null> {
    return this.lastRoomByUser.get(userId) ?? null;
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
