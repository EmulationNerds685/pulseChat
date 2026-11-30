import type {
  ChatMessage,
  OnlineUser,
  RoomCounts,
  RoomSummary,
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

export interface ChatStateStore {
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
  canAccessRoom(roomId: string, userId: string): Promise<boolean>;
  getRoomsForUser(userId: string): Promise<RoomSummary[]>;
  getPublicRoomCounts(): Promise<RoomCounts>;
  pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage>;
  getRoomHistory(
    roomId: string,
    options?: { limit?: number; beforeId?: string }
  ): Promise<RoomHistoryPage>;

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

export class InMemoryChatStateStore implements ChatStateStore {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly memberships = new Map<string, Set<string>>();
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
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _role?: string
  ): Promise<void> {
    let set = this.memberships.get(roomId);
    if (!set) {
      set = new Set<string>();
      this.memberships.set(roomId, set);
    }
    set.add(userId);
  }

  async canAccessRoom(roomId: string, userId: string): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (!room.isPrivate) return true;
    if (room.ownerId === userId) return true;
    return this.memberships.get(roomId)?.has(userId) ?? false;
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
    const room = this.rooms.get(roomId);
    if (!room) return msg;
    room.messages.push(msg);
    return msg;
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
