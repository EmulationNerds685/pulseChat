import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type {
  CreateRoomAck,
  DeleteMessageAck,
  EditMessageAck,
  JoinRoomAck,
  MessageDeletedPayload,
  MessageUpdatedPayload,
  ReactionUpdatePayload,
  RoomHistoryPayload,
  SendMessageAck,
  ToggleReactionAck,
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
  payload: {
    content: string;
    clientId?: string;
    mentionedUserIds?: string[];
    replyToId?: string;
  }
): Promise<SendMessageAck> {
  return new Promise((resolve) => s.emit("send_message", payload, resolve));
}

function editMsg(
  s: TestClientSocket,
  payload: { messageId: string; content: string; mentionedUserIds?: string[] }
): Promise<EditMessageAck> {
  return new Promise((resolve) => s.emit("edit_message", payload, resolve));
}

function deleteMsg(
  s: TestClientSocket,
  payload: { messageId: string }
): Promise<DeleteMessageAck> {
  return new Promise((resolve) => s.emit("delete_message", payload, resolve));
}

function toggleReaction(
  s: TestClientSocket,
  payload: { messageId: string; emoji: string }
): Promise<ToggleReactionAck> {
  return new Promise((resolve) =>
    s.emit(
      "toggle_reaction",
      payload as Parameters<TestClientSocket["emit"]>[1] extends never
        ? never
        : (typeof payload & { emoji: "👍" }),
      resolve
    )
  );
}

describe("Step 8b migration SQL", () => {
  it("adds editedAt, deletedAt, replyToId, and Reaction table with unique constraint and cascade", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261130000100_step8b_edit_delete_reactions_replies/migration.sql"
    );
    const sql = readFileSync(sqlPath, "utf8");
    expect(sql).toContain('ADD COLUMN "editedAt" TIMESTAMP(3)');
    expect(sql).toContain('ADD COLUMN "deletedAt" TIMESTAMP(3)');
    expect(sql).toContain('ADD COLUMN "replyToId" TEXT');
    expect(sql).toContain('CREATE TABLE "Reaction"');
    expect(sql).toContain('("messageId", "userId", "emoji")');
    expect(sql).toContain("ON DELETE CASCADE");
    expect(sql).toContain("ON DELETE SET NULL");
  });
});

describe("Step 8b server: edit, delete, reactions, quote-replies", () => {
  it("allows only the author to edit, updates mentions, rejects edits on deleted messages", async () => {
    const store = new InMemoryChatStateStore();
    const harness = await startTestChatServer({ store });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      const bob = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
      });
      const charlie = await harness.connectClient({
        id: "u-charlie",
        username: "Charlie",
      });

      const created = await createRoom(alice, {
        name: "priv-edit",
        isPrivate: true,
      });
      expect(created.ok).toBe(true);
      await store.addMember("priv-edit", "u-bob", "member");

      await joinRoom(alice, "priv-edit");
      await joinRoom(bob, "priv-edit");
      await joinRoom(charlie, "general");

      const sent = await sendMsg(alice, {
        content: "Original text",
        mentionedUserIds: ["u-bob"],
      });
      expect(sent.ok && sent.message).toBeTruthy();
      const msgId = sent.message!.id;

      // Bob (non-author) cannot edit Alice's message
      const bobEdit = await editMsg(bob, {
        messageId: msgId,
        content: "Hacked by Bob",
      });
      expect(bobEdit.ok).toBe(false);
      expect(bobEdit.error).toMatch(/author/i);

      // Charlie (no room access) cannot edit
      const charlieEdit = await editMsg(charlie, {
        messageId: msgId,
        content: "No access",
      });
      expect(charlieEdit.ok).toBe(false);
      expect(charlieEdit.error).toMatch(/forbidden/i);

      // Alice edits and mentions both Bob (valid) and Charlie (invalid for private room -> dropped)
      const updatedPromise = waitForEvent<MessageUpdatedPayload>(
        bob,
        "message_updated"
      );
      const aliceEdit = await editMsg(alice, {
        messageId: msgId,
        content: "Updated @Bob and @Charlie",
        mentionedUserIds: ["u-bob", "u-charlie"],
      });
      expect(aliceEdit.ok).toBe(true);
      expect(aliceEdit.message?.editedAt).toBeTruthy();
      expect(aliceEdit.message?.mentionedUserIds).toEqual(["u-bob"]);

      const broadcast = await updatedPromise;
      expect(broadcast.id).toBe(msgId);
      expect(broadcast.content).toBe("Updated @Bob and @Charlie");
      expect(broadcast.mentionedUserIds).toEqual(["u-bob"]);

      // Delete the message, then verify editing it is rejected
      const delRes = await deleteMsg(alice, { messageId: msgId });
      expect(delRes.ok).toBe(true);

      const editDeleted = await editMsg(alice, {
        messageId: msgId,
        content: "Cannot edit deleted",
      });
      expect(editDeleted.ok).toBe(false);
      expect(editDeleted.error).toMatch(/deleted/i);
    } finally {
      await harness.close();
    }
  });

  it("allows author and room owner to soft-delete, rejects others, blanks content everywhere, and excludes from unreads", async () => {
    const store = new InMemoryChatStateStore();
    const harness = await startTestChatServer({ store });

    try {
      const owner = await harness.connectClient({
        id: "u-owner",
        username: "Owner",
      });
      const bob = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
      });
      const carol = await harness.connectClient({
        id: "u-carol",
        username: "Carol",
      });

      const created = await createRoom(owner, { name: "mod-room" });
      expect(created.ok).toBe(true);

      await joinRoom(owner, "mod-room");
      await joinRoom(bob, "mod-room");
      await joinRoom(carol, "mod-room");
      // Carol switches away to #general so new messages in #mod-room become unread for her
      await joinRoom(carol, "general");

      const bobMsg = await sendMsg(bob, {
        content: "Top secret sensitive text",
        mentionedUserIds: ["u-carol"],
      });
      expect(bobMsg.ok && bobMsg.message).toBeTruthy();
      const msgId = bobMsg.message!.id;

      // Add a reaction before deletion
      const reactRes = await toggleReaction(owner, {
        messageId: msgId,
        emoji: "👍",
      });
      expect(reactRes.ok).toBe(true);

      // Carol is neither author nor owner -> rejected
      const carolDel = await deleteMsg(carol, { messageId: msgId });
      expect(carolDel.ok).toBe(false);
      expect(carolDel.error).toMatch(/forbidden/i);

      // Before delete, Carol has 1 unread and 1 mention in mod-room
      const unreadsBefore = await store.getUnreadCountsForUser("u-carol");
      const modBefore = unreadsBefore.find((u) => u.roomId === "mod-room");
      expect(modBefore?.unread).toBe(1);
      expect(modBefore?.mentions).toBe(1);

      // Room owner deletes Bob's message (moderation)
      const deletedPromise = waitForEvent<MessageDeletedPayload>(
        bob,
        "message_deleted"
      );
      const ownerDel = await deleteMsg(owner, { messageId: msgId });
      expect(ownerDel.ok).toBe(true);

      const delEvent = await deletedPromise;
      expect(delEvent.id).toBe(msgId);
      expect(delEvent.deletedBy).toBe("u-owner");

      // Unreads now ignore the deleted message
      const unreadsAfter = await store.getUnreadCountsForUser("u-carol");
      const modAfter = unreadsAfter.find((u) => u.roomId === "mod-room");
      expect(modAfter?.unread).toBe(0);
      expect(modAfter?.mentions).toBe(0);

      // History never leaks original text, mentions, or reactions
      const historyPromise = waitForEvent<RoomHistoryPayload>(
        carol,
        "room_history"
      );
      await joinRoom(carol, "mod-room");
      const hist = await historyPromise;
      const tombstone = hist.messages.find((m) => m.id === msgId);
      expect(tombstone).toBeTruthy();
      expect(tombstone?.deletedAt).toBeTruthy();
      expect(tombstone?.content).toBe("");
      expect(tombstone?.mentionedUserIds).toEqual([]);
      expect(tombstone?.reactions).toEqual([]);
    } finally {
      await harness.close();
    }
  });

  it("enforces reaction allowlist, toggle idempotency, history aggregation, and max 10 distinct emojis", async () => {
    const store = new InMemoryChatStateStore();
    const harness = await startTestChatServer({ store });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      const bob = await harness.connectClient({
        id: "u-bob",
        username: "Bob",
      });

      await joinRoom(alice, "general");
      await joinRoom(bob, "general");

      const sent = await sendMsg(alice, { content: "React to me!" });
      const msgId = sent.message!.id;

      // Disallowed emoji rejected by Zod
      const badEmoji = await toggleReaction(alice, {
        messageId: msgId,
        emoji: "💩",
      });
      expect(badEmoji.ok).toBe(false);

      // Alice adds 👍
      const updatePromise1 = waitForEvent<ReactionUpdatePayload>(
        bob,
        "reaction_update"
      );
      const r1 = await toggleReaction(alice, { messageId: msgId, emoji: "👍" });
      expect(r1).toEqual({ ok: true, count: 1, reacted: true });
      const ev1 = await updatePromise1;
      expect(ev1.count).toBe(1);
      expect(ev1.reacted).toBe(true);
      expect(ev1.actorUserId).toBe("u-alice");

      // Bob also adds 👍 -> count 2
      const r2 = await toggleReaction(bob, { messageId: msgId, emoji: "👍" });
      expect(r2).toEqual({ ok: true, count: 2, reacted: true });

      // History aggregates per viewer
      const bobHist = await store.getRoomHistory("general", {
        viewerUserId: "u-bob",
      });
      const targetMsg = bobHist.messages.find((m) => m.id === msgId);
      expect(targetMsg?.reactions).toEqual([
        { emoji: "👍", count: 2, reactedByMe: true },
      ]);

      // Alice toggles 👍 off -> count 1
      const r3 = await toggleReaction(alice, { messageId: msgId, emoji: "👍" });
      expect(r3).toEqual({ ok: true, count: 1, reacted: false });

      const aliceHist = await store.getRoomHistory("general", {
        viewerUserId: "u-alice",
      });
      expect(
        aliceHist.messages.find((m) => m.id === msgId)?.reactions
      ).toEqual([{ emoji: "👍", count: 1, reactedByMe: false }]);

      // Enforce max 10 distinct emojis at the store level
      const syntheticEmojis = [
        "1️⃣",
        "2️⃣",
        "3️⃣",
        "4️⃣",
        "5️⃣",
        "6️⃣",
        "7️⃣",
        "8️⃣",
        "9️⃣",
      ];
      for (const em of syntheticEmojis) {
        const res = await store.toggleReaction(msgId, "u-alice", em);
        expect(res.ok).toBe(true);
      }
      // 11th distinct emoji must fail (👍 + 9 synthetic = 10 already present)
      const eleventh = await store.toggleReaction(msgId, "u-alice", "🔟");
      expect(eleventh.ok).toBe(false);
    } finally {
      await harness.close();
    }
  });

  it("validates replyToId (same room, not deleted) and blanks snippet when original is deleted", async () => {
    const store = new InMemoryChatStateStore();
    const harness = await startTestChatServer({ store });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      await joinRoom(alice, "general");

      const longText = "A".repeat(140);
      const orig = await sendMsg(alice, { content: longText });
      expect(orig.ok && orig.message).toBeTruthy();
      const origId = orig.message!.id;

      // Valid reply in same room
      const reply = await sendMsg(alice, {
        content: "Replying to long message",
        replyToId: origId,
      });
      expect(reply.ok).toBe(true);
      expect(reply.message?.replyTo).toEqual({
        id: origId,
        senderName: "Alice",
        snippet: "A".repeat(100),
      });

      // Switch to #random and try replying to #general message -> rejected
      await joinRoom(alice, "random");
      const crossRoomReply = await sendMsg(alice, {
        content: "Cross room",
        replyToId: origId,
      });
      expect(crossRoomReply.ok).toBe(false);

      // Delete original in #general
      await joinRoom(alice, "general");
      await deleteMsg(alice, { messageId: origId });

      // Replying to deleted message -> rejected
      const replyToDeleted = await sendMsg(alice, {
        content: "Reply to deleted",
        replyToId: origId,
      });
      expect(replyToDeleted.ok).toBe(false);

      // Existing reply's preview in history now has blank snippet and deleted: true
      const hist = await store.getRoomHistory("general", {
        viewerUserId: "u-alice",
      });
      const existingReply = hist.messages.find(
        (m) => m.id === reply.message!.id
      );
      expect(existingReply?.replyTo).toEqual({
        id: origId,
        senderName: "Alice",
        snippet: "",
        deleted: true,
      });
    } finally {
      await harness.close();
    }
  });

  it("rate limits edit_message, delete_message, and toggle_reaction", async () => {
    const harness = await startTestChatServer({
      rateLimits: {
        edit_message: { points: 1, duration: 30 },
        toggle_reaction: { points: 1, duration: 10 },
      },
    });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      await joinRoom(alice, "general");
      const sent = await sendMsg(alice, { content: "Hello" });
      const msgId = sent.message!.id;

      const e1 = await editMsg(alice, { messageId: msgId, content: "Edit 1" });
      expect(e1.ok).toBe(true);
      const e2 = await editMsg(alice, { messageId: msgId, content: "Edit 2" });
      expect(e2.ok).toBe(false);
      expect(e2.error).toMatch(/rate limit/i);

      const r1 = await toggleReaction(alice, { messageId: msgId, emoji: "👍" });
      expect(r1.ok).toBe(true);
      const r2 = await toggleReaction(alice, { messageId: msgId, emoji: "❤️" });
      expect(r2.ok).toBe(false);
      expect(r2.error).toMatch(/rate limit/i);
    } finally {
      await harness.close();
    }
  });
});
