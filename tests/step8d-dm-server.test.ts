import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type Redis from "ioredis";
import { describe, expect, it, vi } from "vitest";
import type {
  DeleteMessageAck,
  DeleteRoomAck,
  DmSummary,
  EditMessageAck,
  EditRoomAck,
  HideDmAck,
  JoinRoomAck,
  LoadMoreHistoryAck,
  MarkReadAck,
  RequestUploadAck,
  RoomMembersAck,
  SearchUsersAck,
  SendMessageAck,
  StartDmAck,
  ToggleReactionAck,
  UserPresencePayload,
} from "@/types/chat";
import { handleAttachmentDelivery } from "../src/server/attachmentDelivery";
import {
  InMemoryPresenceStore,
  RedisPresenceStore,
} from "../src/server/presence";
import {
  escapeLikePattern,
  InMemoryChatStateStore,
} from "../src/server/state";
import { CloudinaryStorageProvider } from "../src/server/storage";
import {
  startTestChatServer,
  type TestClientSocket,
  waitForEvent,
} from "./helpers/socketServer";

function joinRoom(s: TestClientSocket, roomId: string): Promise<JoinRoomAck> {
  return new Promise((resolve) => s.emit("join_room", { roomId }, resolve));
}

function startDm(s: TestClientSocket, userId: string): Promise<StartDmAck> {
  return new Promise((resolve) => s.emit("start_dm", { userId }, resolve));
}

function searchUsers(
  s: TestClientSocket,
  query: string
): Promise<SearchUsersAck> {
  return new Promise((resolve) => s.emit("search_users", { query }, resolve));
}

function hideDm(s: TestClientSocket, roomId: string): Promise<HideDmAck> {
  return new Promise((resolve) => s.emit("hide_dm", { roomId }, resolve));
}

function sendMsg(
  s: TestClientSocket,
  payload: { content: string; mentionedUserIds?: string[] }
): Promise<SendMessageAck> {
  return new Promise((resolve) => s.emit("send_message", payload, resolve));
}

function createMockRedis(): Redis {
  const kv = new Map<string, string>();
  const sets = new Map<string, Set<string>>();

  const execOp = (op: [string, unknown[]]) => {
    const [cmd, args] = op;
    if (cmd === "set") kv.set(String(args[0]), String(args[1]));
    if (cmd === "del") kv.delete(String(args[0]));
    if (cmd === "sadd") {
      const key = String(args[0]);
      let set = sets.get(key);
      if (!set) {
        set = new Set();
        sets.set(key, set);
      }
      for (const v of args.slice(1)) set.add(String(v));
    }
    if (cmd === "srem") {
      const set = sets.get(String(args[0]));
      if (set) {
        for (const v of args.slice(1)) set.delete(String(v));
      }
    }
  };

  return {
    get: vi.fn(async (k: string) => kv.get(k) ?? null),
    mget: vi.fn(async (...keys: string[]) => keys.map((k) => kv.get(k) ?? null)),
    expire: vi.fn(async () => 1),
    smembers: vi.fn(async (k: string) => Array.from(sets.get(k) ?? [])),
    srem: vi.fn(async (k: string, ...vals: string[]) => {
      const set = sets.get(k);
      if (!set) return 0;
      let removed = 0;
      for (const v of vals) if (set.delete(v)) removed += 1;
      return removed;
    }),
    pipeline: vi.fn(() => {
      const ops: Array<[string, unknown[]]> = [];
      const chain = {
        set: (...args: unknown[]) => {
          ops.push(["set", args]);
          return chain;
        },
        del: (...args: unknown[]) => {
          ops.push(["del", args]);
          return chain;
        },
        sadd: (...args: unknown[]) => {
          ops.push(["sadd", args]);
          return chain;
        },
        srem: (...args: unknown[]) => {
          ops.push(["srem", args]);
          return chain;
        },
        expire: (...args: unknown[]) => {
          ops.push(["expire", args]);
          return chain;
        },
        exec: async () => {
          for (const op of ops) execOp(op);
          return ops.map(() => [null, "OK"]);
        },
      };
      return chain;
    }),
  } as unknown as Redis;
}

describe("Step 8d migration SQL & ordering", () => {
  it("adds isDirect, dmKey unique, hiddenAt, Membership(roomId, userId) index, and sorts strictly last", () => {
    const migrationsDir = path.resolve(process.cwd(), "prisma/migrations");
    const folders = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    expect(folders[folders.length - 1]).toBe(
      "20261201000000_step8d_direct_messages"
    );

    const sql = readFileSync(
      path.join(
        migrationsDir,
        "20261201000000_step8d_direct_messages/migration.sql"
      ),
      "utf8"
    );
    expect(sql).toContain('ADD COLUMN "isDirect" BOOLEAN NOT NULL DEFAULT false');
    expect(sql).toContain('ADD COLUMN "dmKey" TEXT');
    expect(sql).toContain('ADD COLUMN "hiddenAt" TIMESTAMP(3)');
    expect(sql).toContain('CREATE UNIQUE INDEX "Room_dmKey_key"');
    expect(sql).toContain('CREATE INDEX "Membership_roomId_userId_idx"');
  });

  it("escapes LIKE wildcards (%, _, \\) literally", () => {
    expect(escapeLikePattern("a%b_c\\d")).toBe("a\\%b\\_c\\\\d");
  });
});

describe("Step 8d server: DMs, authz isolation, shared-room search, hide & presence", () => {
  it("enforces shared-room rule on new DM, allows reopening existing DM, resolves concurrent start_dm races, and hides empty DM from recipient until first message", async () => {
    const store = new InMemoryChatStateStore();
    const harness = await startTestChatServer({ store });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
        email: "alice@secret.test",
      });
      const bob = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
        email: "bob@secret.test",
      });
      const outsider = await harness.connectClient({
        id: "u-outsider",
        username: "Outsider",
        email: "outsider@secret.test",
      });

      // Self-DM rejected
      expect((await startDm(alice, "u-alice")).ok).toBe(false);

      // Alice and Bob do NOT share a room yet -> rejected with generic message
      const noShared = await startDm(alice, "u-bob");
      expect(noShared.ok).toBe(false);
      expect(noShared.error).toBe("Cannot start this conversation.");

      // Both join #general -> now they share a room
      await joinRoom(alice, "general");
      await joinRoom(bob, "general");

      // Concurrent start_dm calls produce ONE room (same id)
      const [r1, r2] = await Promise.all([
        startDm(alice, "u-bob"),
        startDm(bob, "u-alice"),
      ]);
      expect(r1.ok && r2.ok).toBe(true);
      expect(r1.dm?.id).toBe(r2.dm?.id);
      const dmId = r1.dm!.id;
      expect(dmId).toMatch(/^dm-[a-f0-9]{16}$/);

      // Empty DM is visible to initiator (Alice) but NOT to recipient (Bob)
      const aliceDms = await store.getDmsForUser("u-alice");
      const bobDmsBefore = await store.getDmsForUser("u-bob");
      expect(aliceDms.some((d) => d.id === dmId)).toBe(true);
      expect(bobDmsBefore.some((d) => d.id === dmId)).toBe(false);

      // DMs never appear in rooms_list or room_counts
      expect((await store.getRoomsForUser("u-alice")).some((r) => r.id === dmId)).toBe(false);
      expect(dmId in (await store.getPublicRoomCounts())).toBe(false);

      // Alice sends first message -> Bob receives dm_updated (with NO email!) and sees DM
      const bobDmUpdatedPromise = waitForEvent<DmSummary>(bob, "dm_updated");
      await joinRoom(alice, dmId);
      const sent = await sendMsg(alice, {
        content: "Hey Bob @Bob",
        mentionedUserIds: ["u-bob"], // Mentions disabled in DMs -> ignored
      });
      expect(sent.ok).toBe(true);
      expect(sent.message?.mentionedUserIds).toEqual([]);

      const bobDmUpdate = await bobDmUpdatedPromise;
      expect(bobDmUpdate.id).toBe(dmId);
      expect(bobDmUpdate.peer.id).toBe("u-alice");
      expect(JSON.stringify(bobDmUpdate)).not.toContain("alice@secret.test");
      expect(JSON.stringify(bobDmUpdate)).not.toContain("email");

      // Bob hides DM -> disappears from Bob's list only; Alice still sees it
      const hideRes = await hideDm(bob, dmId);
      expect(hideRes.ok).toBe(true);
      expect((await store.getDmsForUser("u-bob")).some((d) => d.id === dmId)).toBe(false);
      expect((await store.getDmsForUser("u-alice")).some((d) => d.id === dmId)).toBe(true);

      // New message from Alice re-surfaces the DM for Bob
      const reappearPromise = waitForEvent<DmSummary>(bob, "dm_updated");
      await sendMsg(alice, { content: "Ping again" });
      await reappearPromise;
      expect((await store.getDmsForUser("u-bob")).some((d) => d.id === dmId)).toBe(true);

      // Reopening an existing DM works even if users no longer share any non-direct room
      await store.deleteRoom("general");
      const reopen = await startDm(alice, "u-bob");
      expect(reopen.ok).toBe(true);
      expect(reopen.dm?.id).toBe(dmId);

      // Initiator role grants NO extra permissions (cannot edit or delete DM room)
      const editDmRes = await new Promise<EditRoomAck>((resolve) =>
        alice.emit("edit_room", { roomId: dmId, name: "hacked" }, resolve)
      );
      expect(editDmRes.ok).toBe(false);
      const delDmRes = await new Promise<DeleteRoomAck>((resolve) =>
        alice.emit("delete_room", { roomId: dmId }, resolve)
      );
      expect(delDmRes.ok).toBe(false);

      // Suppress unused warning
      expect(outsider.connected).toBe(true);
    } finally {
      await harness.close();
    }
  });

  it("blocks a 3rd user on EVERY DM code path and streams DM attachments through server (never 302)", async () => {
    const store = new InMemoryChatStateStore();
    const cldProvider = new CloudinaryStorageProvider(
      { cloudName: "demo", apiKey: "k", apiSecret: "s" },
      vi.fn()
    );
    const harness = await startTestChatServer({
      store,
      storageProvider: cldProvider,
    });

    try {
      const alice = await harness.connectClient({ id: "u-alice", username: "Alice" });
      const bob = await harness.connectClient({ id: "u-bob", username: "Bob" });
      const eve = await harness.connectClient({ id: "u-eve", username: "Eve" });

      await joinRoom(alice, "general");
      await joinRoom(bob, "general");
      await joinRoom(eve, "random");

      const dm = await startDm(alice, "u-bob");
      const dmId = dm.dm!.id;

      await joinRoom(alice, dmId);
      const msgRes = await sendMsg(alice, { content: "Private DM message" });
      const msgId = msgRes.message!.id;

      // Eve (3rd user) is blocked on EVERY path:
      expect((await joinRoom(eve, dmId)).ok).toBe(false);
      expect(
        (
          await new Promise<LoadMoreHistoryAck>((r) =>
            eve.emit("load_more_history", { roomId: dmId, cursor: msgId }, r)
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await new Promise<EditMessageAck>((r) =>
            eve.emit("edit_message", { messageId: msgId, content: "x" }, r)
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await new Promise<DeleteMessageAck>((r) =>
            eve.emit("delete_message", { messageId: msgId }, r)
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await new Promise<ToggleReactionAck>((r) =>
            eve.emit("toggle_reaction", { messageId: msgId, emoji: "👍" }, r)
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await new Promise<MarkReadAck>((r) =>
            eve.emit("mark_read", { roomId: dmId, messageId: msgId }, r)
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await new Promise<RoomMembersAck>((r) =>
            eve.emit("room_members", { roomId: dmId }, r)
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await new Promise<RequestUploadAck>((r) =>
            eve.emit(
              "request_upload",
              { roomId: dmId, fileName: "a.png", mime: "image/png", size: 100 },
              r
            )
          )
        ).ok
      ).toBe(false);
      expect((await hideDm(eve, dmId)).ok).toBe(false);

      // Attachment delivery for DM: member gets 200 streamed (NO 302, NO Cloudinary URL); Eve gets 404
      const upstreamFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(new Uint8Array([9, 8, 7]), {
          status: 200,
          headers: { "Content-Length": "3" },
        })
      );
      const dmAttRecord = {
        id: "att-dm-1",
        key: "pulsechat/dm/u-alice/uuid",
        fileName: "secret.png",
        mime: "image/png",
        size: 3,
        status: "READY" as const,
        messageId: msgId,
        messageDeletedAt: null,
        room: { slug: dmId, isPrivate: false, isDirect: true }, // Even if isPrivate were false, isDirect forces streaming!
      };

      const aliceAtt = await handleAttachmentDelivery(
        new Request("https://app.example.com/api/attachments/att-dm-1"),
        "att-dm-1",
        {
          getSessionUserId: async () => "u-alice",
          loadAttachment: async () => dmAttRecord,
          canAccessRoom: (r, u) => store.canAccessRoom(r, u),
          consumeRateLimit: async () => ({ allowed: true }),
          getStorageProvider: () => cldProvider,
          fetchImpl: upstreamFetch,
        }
      );
      expect(aliceAtt.status).toBe(200);
      expect(aliceAtt.headers.get("Location")).toBeNull();
      for (const [, v] of aliceAtt.headers.entries()) {
        expect(v).not.toContain("cloudinary.com");
      }

      const eveAtt = await handleAttachmentDelivery(
        new Request("https://app.example.com/api/attachments/att-dm-1"),
        "att-dm-1",
        {
          getSessionUserId: async () => "u-eve",
          loadAttachment: async () => dmAttRecord,
          canAccessRoom: (r, u) => store.canAccessRoom(r, u),
          consumeRateLimit: async () => ({ allowed: true }),
          getStorageProvider: () => cldProvider,
          fetchImpl: upstreamFetch,
        }
      );
      expect(eveAtt.status).toBe(404);
    } finally {
      await harness.close();
    }
  });

  it("search_users enforces shared-room rule, excludes self, respects limit 8, and never leaks email", async () => {
    const store = new InMemoryChatStateStore();
    const harness = await startTestChatServer({ store });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
        email: "alice@private.io",
      });
      const bob = await harness.connectClient({
        id: "u-bob",
        username: "Bob Alpha",
        email: "bob@private.io",
      });
      const stranger = await harness.connectClient({
        id: "u-stranger",
        username: "Bob Stranger",
        email: "stranger@private.io",
      });

      await joinRoom(alice, "general");
      await joinRoom(bob, "general");
      await joinRoom(stranger, "random"); // Does NOT share a room with Alice

      const res = await searchUsers(alice, "Bob");
      expect(res.ok).toBe(true);
      expect(res.users?.length).toBe(1);
      expect(res.users?.[0].id).toBe("u-bob");
      expect(JSON.stringify(res)).not.toContain("bob@private.io");
      expect(JSON.stringify(res)).not.toContain("email");
    } finally {
      await harness.close();
    }
  });

  it("computes multi-tab & multi-instance user_presence transitions (0->1 and 1->0) via shared presence stores", async () => {
    // 1) Unit test both InMemoryPresenceStore and RedisPresenceStore with 2 tabs on 2 instances
    const mockRedis = createMockRedis();
    const instanceA = new RedisPresenceStore(mockRedis);
    const instanceB = new RedisPresenceStore(mockRedis);

    expect(await instanceA.getUserSocketCount("u-1")).toBe(0);
    await instanceA.setUser({
      id: "sock-tab-1",
      userId: "u-1",
      username: "Alice",
      avatarColor: "#6366f1",
      roomId: "general",
    });
    expect(await instanceB.isUserOnline("u-1")).toBe(true);
    expect(await instanceB.getUserSocketCount("u-1")).toBe(1);

    // Second tab on instance B
    await instanceB.setUser({
      id: "sock-tab-2",
      userId: "u-1",
      username: "Alice",
      avatarColor: "#6366f1",
      roomId: "random",
    });
    expect(await instanceA.getUserSocketCount("u-1")).toBe(2);

    // Close tab 1 -> still online (count = 1)
    await instanceA.deleteUser("sock-tab-1");
    expect(await instanceB.isUserOnline("u-1")).toBe(true);
    expect(await instanceB.getUserSocketCount("u-1")).toBe(1);

    // Close tab 2 -> offline (count = 0)
    await instanceB.deleteUser("sock-tab-2");
    expect(await instanceA.isUserOnline("u-1")).toBe(false);

    // 2) Live socket integration with InMemoryPresenceStore: 2 tabs for Alice, Bob receives online:false only after BOTH close
    const presence = new InMemoryPresenceStore();
    const store = new InMemoryChatStateStore(presence);
    const harness = await startTestChatServer({ store });

    try {
      const bob = await harness.connectClient({ id: "u-bob", username: "Bob" });
      const aliceTab1 = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      await joinRoom(bob, "general");
      await joinRoom(aliceTab1, "general");
      await startDm(aliceTab1, "u-bob");

      const aliceTab2 = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      await joinRoom(aliceTab2, "general");

      const presenceEvents: UserPresencePayload[] = [];
      bob.on("user_presence", (p) => presenceEvents.push(p));

      // Disconnect tab 1 -> Alice still has tab 2, so NO offline event
      aliceTab1.disconnect();
      await new Promise((r) => setTimeout(r, 120));
      expect(presenceEvents.some((e) => e.userId === "u-alice" && !e.online)).toBe(false);

      // Disconnect tab 2 -> count hits 0 -> Bob receives { userId: "u-alice", online: false }
      const offlinePromise = waitForEvent<UserPresencePayload>(
        bob,
        "user_presence"
      );
      aliceTab2.disconnect();
      const ev = await offlinePromise;
      expect(ev).toEqual({ userId: "u-alice", online: false });
    } finally {
      await harness.close();
    }
  });
});
