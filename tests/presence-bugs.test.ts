import type Redis from "ioredis";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InMemoryPresenceStore,
  RedisPresenceStore,
} from "../src/server/presence";
import { InMemoryChatStateStore } from "../src/server/state";
import type { JoinRoomAck, OnlineUser } from "../src/types/chat";
import {
  PRESENCE_HEARTBEAT_INTERVAL_MS,
  PRESENCE_TTL_SECONDS,
} from "../src/types/constants";
import {
  startTestChatServer,
  type TestClientSocket,
  waitForEvent,
} from "./helpers/socketServer";

function joinRoom(socket: TestClientSocket, roomId: string): Promise<JoinRoomAck> {
  return new Promise((resolve) => {
    socket.emit("join_room", { roomId }, (res) => resolve(res));
  });
}

/**
 * Lightweight TTL-aware fake Redis implementing the subset of ioredis used by RedisPresenceStore.
 */
class FakeTtlRedis {
  private readonly strings = new Map<
    string,
    { value: string; expiresAt: number | null }
  >();
  private readonly sets = new Map<
    string,
    { members: Set<string>; expiresAt: number | null }
  >();

  private isExpired(expiresAt: number | null): boolean {
    return expiresAt !== null && Date.now() >= expiresAt;
  }

  private getStringEntry(key: string) {
    const entry = this.strings.get(key);
    if (!entry) return undefined;
    if (this.isExpired(entry.expiresAt)) {
      this.strings.delete(key);
      return undefined;
    }
    return entry;
  }

  private getSetEntry(key: string) {
    const entry = this.sets.get(key);
    if (!entry) return undefined;
    if (this.isExpired(entry.expiresAt)) {
      this.sets.delete(key);
      return undefined;
    }
    return entry;
  }

  async get(key: string): Promise<string | null> {
    return this.getStringEntry(key)?.value ?? null;
  }

  async set(
    key: string,
    value: string,
    mode?: string,
    ttlSeconds?: number
  ): Promise<"OK"> {
    const expiresAt =
      mode === "EX" && typeof ttlSeconds === "number"
        ? Date.now() + ttlSeconds * 1000
        : null;
    this.strings.set(key, { value, expiresAt });
    return "OK";
  }

  async del(key: string): Promise<number> {
    const existed = this.strings.delete(key) || this.sets.delete(key);
    return existed ? 1 : 0;
  }

  async expire(key: string, ttlSeconds: number): Promise<number> {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    const str = this.getStringEntry(key);
    if (str) {
      str.expiresAt = expiresAt;
      return 1;
    }
    const set = this.getSetEntry(key);
    if (set) {
      set.expiresAt = expiresAt;
      return 1;
    }
    return 0;
  }

  async sadd(key: string, ...members: string[]): Promise<number> {
    let entry = this.getSetEntry(key);
    if (!entry) {
      entry = { members: new Set(), expiresAt: null };
      this.sets.set(key, entry);
    }
    let added = 0;
    for (const m of members) {
      if (!entry.members.has(m)) {
        entry.members.add(m);
        added += 1;
      }
    }
    return added;
  }

  async srem(key: string, ...members: string[]): Promise<number> {
    const entry = this.getSetEntry(key);
    if (!entry) return 0;
    let removed = 0;
    for (const m of members) {
      if (entry.members.delete(m)) removed += 1;
    }
    return removed;
  }

  async smembers(key: string): Promise<string[]> {
    const entry = this.getSetEntry(key);
    return entry ? Array.from(entry.members) : [];
  }

  async mget(...keys: string[]): Promise<Array<string | null>> {
    return keys.map((k) => this.getStringEntry(k)?.value ?? null);
  }

  pipeline() {
    const ops: Array<() => Promise<unknown>> = [];
    const api = {
      set: (k: string, v: string, m?: string, ttl?: number) => {
        ops.push(() => this.set(k, v, m, ttl));
        return api;
      },
      del: (k: string) => {
        ops.push(() => this.del(k));
        return api;
      },
      expire: (k: string, ttl: number) => {
        ops.push(() => this.expire(k, ttl));
        return api;
      },
      sadd: (k: string, ...m: string[]) => {
        ops.push(() => this.sadd(k, ...m));
        return api;
      },
      srem: (k: string, ...m: string[]) => {
        ops.push(() => this.srem(k, ...m));
        return api;
      },
      exec: async () => {
        for (const op of ops) {
          await op();
        }
        return [];
      },
    };
    return api;
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Presence avatarMode propagation", () => {
  it("returns avatarMode in InMemoryPresenceStore and defaults missing mode to PHOTO", async () => {
    const store = new InMemoryPresenceStore();
    await store.setUser({
      id: "s1",
      userId: "u1",
      username: "Alice",
      avatarColor: "#10b981",
      avatarImage: "https://example.com/a.png",
      avatarMode: "COLOR",
      roomId: "general",
    });
    await store.setUser({
      id: "s2",
      userId: "u2",
      username: "Legacy",
      avatarColor: "#6366f1",
      avatarImage: null,
      roomId: "general",
    });

    const users = await store.getUsersInRoom("general");
    expect(users).toEqual([
      expect.objectContaining({ id: "s1", avatarMode: "COLOR" }),
      expect.objectContaining({ id: "s2", avatarMode: "PHOTO" }),
    ]);
  });

  it("returns avatarMode in RedisPresenceStore and defaults legacy JSON without avatarMode to PHOTO", async () => {
    const fakeRedis = new FakeTtlRedis();
    const store = new RedisPresenceStore(fakeRedis as unknown as Redis);

    await store.setUser({
      id: "s1",
      userId: "u1",
      username: "Alice",
      avatarColor: "#10b981",
      avatarImage: "https://example.com/a.png",
      avatarMode: "COLOR",
      roomId: "general",
    });

    // Simulate a legacy Redis record written before avatarMode existed
    await fakeRedis.set(
      "chat:socket:s-legacy",
      JSON.stringify({
        id: "s-legacy",
        userId: "u-legacy",
        username: "LegacyUser",
        avatarColor: "#6366f1",
        avatarImage: "https://example.com/old.png",
        roomId: "general",
      }),
      "EX",
      PRESENCE_TTL_SECONDS
    );
    await fakeRedis.sadd("chat:room:general:sockets", "s-legacy");

    const users = await store.getUsersInRoom("general");
    expect(users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "s1", avatarMode: "COLOR" }),
        expect.objectContaining({ id: "s-legacy", avatarMode: "PHOTO" }),
      ])
    );
  });

  it("broadcasts avatarMode in room_users on join and updates for room members after profile update", async () => {
    const harness = await startTestChatServer();

    try {
      const bob = await harness.connectClient({
        id: "user-bob",
        username: "Bob",
        avatarColor: "#6366f1",
        avatarMode: "PHOTO",
      });
      await joinRoom(bob, "general");

      const bobSeesAliceJoin = waitForEvent<OnlineUser[]>(bob, "room_users");
      const alice1 = await harness.connectClient({
        id: "user-alice",
        username: "Alice",
        avatarColor: "#10b981",
        avatarMode: "COLOR",
        image: "https://avatars.githubusercontent.com/u/1?v=4",
      });
      await joinRoom(alice1, "general");

      const usersAfterJoin = await bobSeesAliceJoin;
      const aliceEntry = usersAfterJoin.find((u) => u.userId === "user-alice");
      expect(aliceEntry).toMatchObject({
        username: "Alice",
        avatarColor: "#10b981",
        avatarMode: "COLOR",
      });

      // Simulate profile update (name, avatarColor, avatarMode) + reconnect/rejoin
      const bobSeesDisconnect = waitForEvent<OnlineUser[]>(bob, "room_users");
      alice1.disconnect();
      await bobSeesDisconnect;

      const bobSeesUpdated = waitForEvent<OnlineUser[]>(bob, "room_users");
      const alice2 = await harness.connectClient({
        id: "user-alice",
        username: "Alice Updated",
        avatarColor: "#ec4899",
        avatarMode: "PHOTO",
        image: "https://avatars.githubusercontent.com/u/1?v=4",
      });
      await joinRoom(alice2, "general");

      const updatedUsers = await bobSeesUpdated;
      expect(
        updatedUsers.find((u) => u.userId === "user-alice")
      ).toMatchObject({
        username: "Alice Updated",
        avatarColor: "#ec4899",
        avatarMode: "PHOTO",
      });
    } finally {
      await harness.close();
    }
  });
});

describe("Redis presence heartbeat & TTL expiration", () => {
  it("keeps an idle socket alive beyond TTL while heartbeating and expires after heartbeat stops", async () => {
    vi.useFakeTimers();
    const fakeRedis = new FakeTtlRedis();
    const store = new RedisPresenceStore(fakeRedis as unknown as Redis, {
      presenceTtlSeconds: PRESENCE_TTL_SECONDS,
    });

    await store.setUser({
      id: "idle-sock",
      userId: "u-idle",
      username: "IdleUser",
      avatarColor: "#6366f1",
      avatarMode: "PHOTO",
      roomId: "general",
    });

    const timer = setInterval(() => {
      void store.refreshUserPresence("idle-sock");
    }, PRESENCE_HEARTBEAT_INTERVAL_MS);

    // Advance 210 seconds (well past the 90s TTL) with zero user activity
    for (let i = 0; i < 7; i++) {
      await vi.advanceTimersByTimeAsync(PRESENCE_HEARTBEAT_INTERVAL_MS);
    }

    const stillOnline = await store.getUsersInRoom("general");
    expect(stillOnline).toHaveLength(1);
    expect(stillOnline[0].id).toBe("idle-sock");

    // Simulate crashed instance: heartbeat stops without disconnect cleanup
    clearInterval(timer);
    await vi.advanceTimersByTimeAsync((PRESENCE_TTL_SECONDS + 1) * 1000);

    const afterCrashTtl = await store.getUsersInRoom("general");
    expect(afterCrashTtl).toHaveLength(0);
  });

  it("clears the per-socket heartbeat interval immediately on disconnect (no leaked timers)", async () => {
    const store = new InMemoryChatStateStore();
    const refreshSpy = vi.spyOn(store, "refreshUserPresence");

    const harness = await startTestChatServer({
      store,
      presenceHeartbeatIntervalMs: 40,
    });

    try {
      const client = await harness.connectClient();
      await joinRoom(client, "general");

      // Wait for at least one heartbeat tick
      await new Promise((r) => setTimeout(r, 110));
      const callsBeforeDisconnect = refreshSpy.mock.calls.length;
      expect(callsBeforeDisconnect).toBeGreaterThanOrEqual(1);

      client.disconnect();
      // Give disconnect handler a moment to run, then record call count
      await new Promise((r) => setTimeout(r, 50));
      const callsRightAfterDisconnect = refreshSpy.mock.calls.length;

      // Wait multiple heartbeat intervals; count must not increase
      await new Promise((r) => setTimeout(r, 150));
      expect(refreshSpy.mock.calls.length).toBe(callsRightAfterDisconnect);
    } finally {
      await harness.close();
    }
  });
});
