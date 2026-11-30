import type Redis from "ioredis";
import type { OnlineUser, TypingUser, UserRecord } from "../types/chat";
import {
  PRESENCE_TTL_SECONDS,
  TYPING_TTL_SECONDS,
} from "../types/constants";

export interface ChatPresenceStore {
  getUser(socketId: string): Promise<UserRecord | undefined>;
  setUser(user: UserRecord): Promise<void>;
  deleteUser(socketId: string): Promise<void>;
  refreshUserPresence(socketId: string): Promise<void>;
  getUsersInRoom(roomId: string): Promise<OnlineUser[]>;
  getRoomUserCount(roomId: string): Promise<number>;

  setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean>;
  clearTyping(roomId: string, socketId: string): Promise<boolean>;
  clearRoomTyping(roomId: string): Promise<void>;
  getTypingUsers(roomId: string): Promise<TypingUser[]>;
}

export class InMemoryPresenceStore implements ChatPresenceStore {
  private readonly users = new Map<string, UserRecord>();
  private readonly typingByRoom = new Map<string, Map<string, string>>();

  async getUser(socketId: string): Promise<UserRecord | undefined> {
    return this.users.get(socketId);
  }

  async setUser(user: UserRecord): Promise<void> {
    this.users.set(user.id, user);
  }

  async deleteUser(socketId: string): Promise<void> {
    this.users.delete(socketId);
  }

  async refreshUserPresence(): Promise<void> {
    // In-memory presence has no TTL to refresh.
  }

  async getUsersInRoom(roomId: string): Promise<OnlineUser[]> {
    const list: OnlineUser[] = [];
    for (const u of this.users.values()) {
      if (u.roomId === roomId) {
        list.push({
          id: u.id,
          userId: u.userId,
          username: u.username,
          avatarColor: u.avatarColor,
          avatarImage: u.avatarImage ?? null,
          avatarMode: u.avatarMode ?? "PHOTO",
        });
      }
    }
    return list;
  }

  async getRoomUserCount(roomId: string): Promise<number> {
    let count = 0;
    for (const u of this.users.values()) {
      if (u.roomId === roomId) count += 1;
    }
    return count;
  }

  async setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean> {
    let map = this.typingByRoom.get(roomId);
    if (!map) {
      map = new Map<string, string>();
      this.typingByRoom.set(roomId, map);
    }
    if (map.get(socketId) === username) {
      return false;
    }
    map.set(socketId, username);
    return true;
  }

  async clearTyping(roomId: string, socketId: string): Promise<boolean> {
    const map = this.typingByRoom.get(roomId);
    if (!map || !map.has(socketId)) {
      return false;
    }
    map.delete(socketId);
    return true;
  }

  async clearRoomTyping(roomId: string): Promise<void> {
    this.typingByRoom.delete(roomId);
  }

  async getTypingUsers(roomId: string): Promise<TypingUser[]> {
    const map = this.typingByRoom.get(roomId);
    if (!map) return [];
    return Array.from(map.entries(), ([id, username]) => ({ id, username }));
  }
}

export interface RedisPresenceOptions {
  presenceTtlSeconds?: number;
  typingTtlSeconds?: number;
  keyPrefix?: string;
}

export class RedisPresenceStore implements ChatPresenceStore {
  private readonly redis: Redis;
  private readonly presenceTtl: number;
  private readonly typingTtl: number;
  private readonly prefix: string;

  constructor(redis: Redis, options: RedisPresenceOptions = {}) {
    this.redis = redis;
    this.presenceTtl = options.presenceTtlSeconds ?? PRESENCE_TTL_SECONDS;
    this.typingTtl = options.typingTtlSeconds ?? TYPING_TTL_SECONDS;
    this.prefix = options.keyPrefix ?? "chat";
  }

  private socketKey(socketId: string): string {
    return `${this.prefix}:socket:${socketId}`;
  }

  private roomSocketsKey(roomId: string): string {
    return `${this.prefix}:room:${roomId}:sockets`;
  }

  private typingKey(roomId: string, socketId: string): string {
    return `${this.prefix}:typing:${roomId}:${socketId}`;
  }

  private typingSetKey(roomId: string): string {
    return `${this.prefix}:typing_set:${roomId}`;
  }

  async getUser(socketId: string): Promise<UserRecord | undefined> {
    const raw = await this.redis.get(this.socketKey(socketId));
    if (!raw) return undefined;
    try {
      const user = JSON.parse(raw) as UserRecord;
      // Refresh presence TTL on read/activity
      await this.redis.expire(this.socketKey(socketId), this.presenceTtl);
      return user;
    } catch {
      return undefined;
    }
  }

  async setUser(user: UserRecord): Promise<void> {
    const prev = await this.getUser(user.id);
    const pipeline = this.redis.pipeline();
    if (prev && prev.roomId !== user.roomId) {
      pipeline.srem(this.roomSocketsKey(prev.roomId), user.id);
    }
    pipeline.set(
      this.socketKey(user.id),
      JSON.stringify(user),
      "EX",
      this.presenceTtl
    );
    pipeline.sadd(this.roomSocketsKey(user.roomId), user.id);
    pipeline.expire(this.roomSocketsKey(user.roomId), this.presenceTtl * 2);
    await pipeline.exec();
  }

  async deleteUser(socketId: string): Promise<void> {
    const prev = await this.getUser(socketId);
    const pipeline = this.redis.pipeline();
    pipeline.del(this.socketKey(socketId));
    if (prev) {
      pipeline.srem(this.roomSocketsKey(prev.roomId), socketId);
    }
    await pipeline.exec();
  }

  async refreshUserPresence(socketId: string): Promise<void> {
    const raw = await this.redis.get(this.socketKey(socketId));
    if (!raw) return;
    try {
      const user = JSON.parse(raw) as UserRecord;
      const pipeline = this.redis.pipeline();
      pipeline.expire(this.socketKey(socketId), this.presenceTtl);
      if (user.roomId) {
        pipeline.expire(this.roomSocketsKey(user.roomId), this.presenceTtl * 2);
      }
      await pipeline.exec();
    } catch {
      // Ignore malformed presence record
    }
  }

  async getUsersInRoom(roomId: string): Promise<OnlineUser[]> {
    const socketIds = await this.redis.smembers(this.roomSocketsKey(roomId));
    if (socketIds.length === 0) return [];

    const keys = socketIds.map((id) => this.socketKey(id));
    const values = await this.redis.mget(...keys);

    const online: OnlineUser[] = [];
    const staleIds: string[] = [];

    for (let i = 0; i < socketIds.length; i++) {
      const raw = values[i];
      if (!raw) {
        staleIds.push(socketIds[i]);
        continue;
      }
      try {
        const u = JSON.parse(raw) as UserRecord;
        if (u.roomId === roomId) {
          online.push({
            id: u.id,
            userId: u.userId,
            username: u.username,
            avatarColor: u.avatarColor,
            avatarImage: u.avatarImage ?? null,
            avatarMode: u.avatarMode ?? "PHOTO",
          });
        } else {
          staleIds.push(socketIds[i]);
        }
      } catch {
        staleIds.push(socketIds[i]);
      }
    }

    if (staleIds.length > 0) {
      await this.redis.srem(this.roomSocketsKey(roomId), ...staleIds);
    }

    return online;
  }

  async getRoomUserCount(roomId: string): Promise<number> {
    const users = await this.getUsersInRoom(roomId);
    return users.length;
  }

  async setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean> {
    const key = this.typingKey(roomId, socketId);
    const existing = await this.redis.get(key);
    const pipeline = this.redis.pipeline();
    pipeline.set(key, username, "EX", this.typingTtl);
    pipeline.sadd(this.typingSetKey(roomId), socketId);
    pipeline.expire(this.typingSetKey(roomId), this.typingTtl * 2);
    await pipeline.exec();
    return existing !== username;
  }

  async clearTyping(roomId: string, socketId: string): Promise<boolean> {
    const key = this.typingKey(roomId, socketId);
    const deleted = await this.redis.del(key);
    await this.redis.srem(this.typingSetKey(roomId), socketId);
    return deleted > 0;
  }

  async clearRoomTyping(roomId: string): Promise<void> {
    const socketIds = await this.redis.smembers(this.typingSetKey(roomId));
    const pipeline = this.redis.pipeline();
    for (const id of socketIds) {
      pipeline.del(this.typingKey(roomId, id));
    }
    pipeline.del(this.typingSetKey(roomId));
    await pipeline.exec();
  }

  async getTypingUsers(roomId: string): Promise<TypingUser[]> {
    const socketIds = await this.redis.smembers(this.typingSetKey(roomId));
    if (socketIds.length === 0) return [];

    const keys = socketIds.map((id) => this.typingKey(roomId, id));
    const values = await this.redis.mget(...keys);

    const typing: TypingUser[] = [];
    const staleIds: string[] = [];

    for (let i = 0; i < socketIds.length; i++) {
      const username = values[i];
      if (!username) {
        staleIds.push(socketIds[i]);
        continue;
      }
      typing.push({ id: socketIds[i], username });
    }

    if (staleIds.length > 0) {
      await this.redis.srem(this.typingSetKey(roomId), ...staleIds);
    }

    return typing;
  }
}
