import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type {
  CreateRoomAck,
  JoinRoomAck,
  MarkReadAck,
  ReadUpdatePayload,
  RoomHistoryPayload,
  RoomMembersAck,
  RoomUnreadCount,
  SendMessageAck,
  UnreadUpdatePayload,
} from "@/types/chat";
import { InMemoryChatStateStore } from "../src/server/state";
import {
  startTestChatServer,
  type TestClientSocket,
  waitForEvent,
} from "./helpers/socketServer";

function joinRoom(s: TestClientSocket, roomId: string): Promise<JoinRoomAck> {
  return new Promise((resolve) => s.emit("join_room", { roomId }, resolve));
}

function createRoom(
  s: TestClientSocket,
  payload: { name: string; description?: string; isPrivate?: boolean }
): Promise<CreateRoomAck> {
  return new Promise((resolve) => s.emit("create_room", payload, resolve));
}

function sendMsg(
  s: TestClientSocket,
  payload: { content: string; clientId?: string; mentionedUserIds?: string[] }
): Promise<SendMessageAck> {
  return new Promise((resolve) => s.emit("send_message", payload, resolve));
}

function markRead(
  s: TestClientSocket,
  payload: { roomId: string; messageId: string }
): Promise<MarkReadAck> {
  return new Promise((resolve) => s.emit("mark_read", payload, resolve));
}

function getMembers(
  s: TestClientSocket,
  payload: { roomId: string; query?: string; limit?: number }
): Promise<RoomMembersAck> {
  return new Promise((resolve) => s.emit("room_members", payload, resolve));
}

describe("Step 8a migration SQL", () => {
  it("backfills Membership.lastReadAt = NOW() to prevent false unread floods", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261130000000_step8a_read_state_mentions/migration.sql"
    );
    const sql = readFileSync(sqlPath, "utf8");
    expect(sql).toContain('UPDATE "Membership" SET "lastReadAt" = NOW();');
    expect(sql).toContain('ADD COLUMN "readReceipts" BOOLEAN NOT NULL DEFAULT true');
    expect(sql).toContain('ADD COLUMN "lastReadMessageId" TEXT');
    expect(sql).toContain('CREATE TABLE "MessageMention"');
  });
});

describe("Step 8a server: read state, unreads, mentions, idempotency & receipts", () => {
  it("mark_read only moves forward, rejects foreign messages, and throttles/coalesces", async () => {
    const store = new InMemoryChatStateStore();
    const markSpy = vi.spyOn(store, "markReadForward");
    const harness = await startTestChatServer({
      store,
      markReadThrottleMs: 120,
    });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      await joinRoom(alice, "general");

      const m1 = await sendMsg(alice, { content: "First" });
      const m2 = await sendMsg(alice, { content: "Second" });
      const m3 = await sendMsg(alice, { content: "Third" });
      expect(m1.ok && m2.ok && m3.ok).toBe(true);

      // Foreign message ID rejected
      const badRes = await markRead(alice, {
        roomId: "general",
        messageId: "non-existent-id",
      });
      expect(badRes.ok).toBe(false);

      // First mark_read executes immediately
      const r1 = await markRead(alice, {
        roomId: "general",
        messageId: m1.message!.id,
      });
      expect(r1.ok).toBe(true);
      expect(await store.getUserLastReadMessageId("general", "u-alice")).toBe(
        m1.message!.id
      );

      // Rapid subsequent mark_read calls within throttle window coalesce to m3
      const callsBeforeBurst = markSpy.mock.calls.length;
      const p2 = markRead(alice, {
        roomId: "general",
        messageId: m2.message!.id,
      });
      const p3 = markRead(alice, {
        roomId: "general",
        messageId: m3.message!.id,
      });
      await Promise.all([p2, p3]);
      expect(markSpy.mock.calls.length).toBe(callsBeforeBurst + 1);
      expect(await store.getUserLastReadMessageId("general", "u-alice")).toBe(
        m3.message!.id
      );

      // Moving backward to m1 is ignored (position stays at m3)
      await new Promise((r) => setTimeout(r, 150));
      await markRead(alice, { roomId: "general", messageId: m1.message!.id });
      expect(await store.getUserLastReadMessageId("general", "u-alice")).toBe(
        m3.message!.id
      );
    } finally {
      await harness.close();
    }
  });

  it("computes unread & mention counts excluding own messages, skips active viewers, and syncs tabs via user:<id>", async () => {
    const harness = await startTestChatServer({ markReadThrottleMs: 10 });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      const bobTab1 = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
      });
      const bobTab2 = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
      });

      // Both join #general first so Bob has a membership, then Bob moves to #tech
      await joinRoom(alice, "general");
      await joinRoom(bobTab1, "general");
      await joinRoom(bobTab1, "tech");
      await joinRoom(bobTab2, "tech");

      const bobTab1Unread = waitForEvent<UnreadUpdatePayload>(
        bobTab1,
        "unread_update"
      );
      const bobTab2Unread = waitForEvent<UnreadUpdatePayload>(
        bobTab2,
        "unread_update"
      );

      const sent = await sendMsg(alice, {
        content: "Hey @Bob check this",
        mentionedUserIds: ["u-bob"],
      });
      expect(sent.ok).toBe(true);
      expect(sent.message?.mentionedUserIds).toEqual(["u-bob"]);

      // Both tabs of Bob receive unread_update with unreadDelta: 1, mentionDelta: 1
      expect(await bobTab1Unread).toEqual({
        roomId: "general",
        unreadDelta: 1,
        mentionDelta: 1,
      });
      expect(await bobTab2Unread).toEqual({
        roomId: "general",
        unreadDelta: 1,
        mentionDelta: 1,
      });

      // Fresh connection for Bob receives accurate unread_counts
      const bobTab3 = harness.connectRaw({
        extraHeaders: {
          "x-test-user": JSON.stringify({
            id: "u-bob",
            username: "Bob",
            avatarColor: "#6366f1",
          }),
        },
      });
      const counts = await waitForEvent<RoomUnreadCount[]>(
        bobTab3,
        "unread_counts"
      );
      expect(counts.find((c) => c.roomId === "general")).toEqual({
        roomId: "general",
        unread: 1,
        mentions: 1,
      });

      // Multi-tab sync: bobTab1 marks read -> bobTab2 receives unread: 0
      const bobTab2Clear = waitForEvent<UnreadUpdatePayload>(
        bobTab2,
        "unread_update"
      );
      await markRead(bobTab1, {
        roomId: "general",
        messageId: sent.message!.id,
      });
      expect(await bobTab2Clear).toEqual({
        roomId: "general",
        unread: 0,
        mentions: 0,
      });

      // Active viewer gets NO unread increment
      await joinRoom(bobTab1, "general");
      let unexpectedUnread = false;
      bobTab1.once("unread_update", () => {
        unexpectedUnread = true;
      });
      await sendMsg(alice, { content: "You are right here" });
      await new Promise((r) => setTimeout(r, 80));
      expect(unexpectedUnread).toBe(false);
    } finally {
      await harness.close();
    }
  });

  it("drops invalid mentionedUserIds on private rooms and deduplicates duplicate clientId", async () => {
    const harness = await startTestChatServer();

    try {
      const owner = await harness.connectClient({
        id: "u-owner",
        username: "Owner",
      });
      const created = await createRoom(owner, {
        name: "secret-room",
        isPrivate: true,
      });
      expect(created.ok).toBe(true);
      await joinRoom(owner, "secret-room");

      // Mentioning outsider who cannot access private room is silently dropped
      const res1 = await sendMsg(owner, {
        content: "Ping @Outsider and @Owner",
        clientId: "cid-123",
        mentionedUserIds: ["u-outsider", "u-owner"],
      });
      expect(res1.ok).toBe(true);
      expect(res1.clientId).toBe("cid-123");
      expect(res1.message?.mentionedUserIds).toEqual(["u-owner"]);

      // Duplicate clientId returns the same message and does NOT create a second one
      const res2 = await sendMsg(owner, {
        content: "Ping @Outsider and @Owner",
        clientId: "cid-123",
        mentionedUserIds: ["u-owner"],
      });
      expect(res2.ok).toBe(true);
      expect(res2.message?.id).toBe(res1.message?.id);

      const history = await harness.store.getRoomHistory("secret-room");
      const userMsgs = history.messages.filter((m) => m.type === "message");
      expect(userMsgs).toHaveLength(1);
    } finally {
      await harness.close();
    }
  });

  it("enforces reciprocal read receipts and exposes room_members without emails", async () => {
    const harness = await startTestChatServer({ markReadThrottleMs: 10 });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
        email: "alice@secret.example",
        readReceipts: true,
      });
      const bobPrivate = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
        email: "bob@secret.example",
        readReceipts: false,
      });
      const carol = await harness.connectClient({
        id: "u-carol",
        username: "Carol",
        readReceipts: true,
      });

      await joinRoom(alice, "general");
      await joinRoom(bobPrivate, "general");
      await joinRoom(carol, "general");

      const msg = await sendMsg(alice, { content: "Receipt test" });

      // Bob (readReceipts: false) marks read -> Alice must NOT receive read_update
      let receivedFromBob = false;
      alice.on("read_update", (p: ReadUpdatePayload) => {
        if (p.userId === "u-bob") receivedFromBob = true;
      });
      await markRead(bobPrivate, {
        roomId: "general",
        messageId: msg.message!.id,
      });
      await new Promise((r) => setTimeout(r, 60));
      expect(receivedFromBob).toBe(false);

      // Carol (readReceipts: true) marks read -> Alice receives read_update
      const carolReadPromise = waitForEvent<ReadUpdatePayload>(
        alice,
        "read_update"
      );
      await markRead(carol, {
        roomId: "general",
        messageId: msg.message!.id,
      });
      const carolRead = await carolReadPromise;
      expect(carolRead.userId).toBe("u-carol");
      expect(carolRead.lastReadMessageId).toBe(msg.message!.id);

      // Reciprocal: Bob (readReceipts: false) rejoining gets empty readStates
      const bobHistoryPromise = waitForEvent<RoomHistoryPayload>(
        bobPrivate,
        "room_history"
      );
      await joinRoom(bobPrivate, "general");
      const bobHistory = await bobHistoryPromise;
      expect(bobHistory.readStates).toEqual([]);

      // Alice (readReceipts: true) rejoining sees Carol's readState, NOT Bob's
      const aliceHistoryPromise = waitForEvent<RoomHistoryPayload>(
        alice,
        "room_history"
      );
      await joinRoom(alice, "general");
      const aliceHistory = await aliceHistoryPromise;
      expect(aliceHistory.readStates?.map((r) => r.userId)).toEqual([
        "u-carol",
      ]);

      // room_members returns matching members without email field
      const membersRes = await getMembers(alice, {
        roomId: "general",
        query: "Al",
        limit: 8,
      });
      expect(membersRes.ok).toBe(true);
      expect(membersRes.members).toHaveLength(1);
      expect(membersRes.members?.[0].username).toBe("Alice");
      expect("email" in (membersRes.members?.[0] ?? {})).toBe(false);
    } finally {
      await harness.close();
    }
  });
});
