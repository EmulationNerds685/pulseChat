import { afterEach, describe, expect, it } from "vitest";
import {
  startTestChatServer,
  waitForEvent,
  type TestChatServer,
} from "./helpers/socketServer";

let server: TestChatServer | null = null;

afterEach(async () => {
  if (server) {
    await server.close();
    server = null;
  }
});

describe("Socket.IO chat server (bugs 1-4 & pagination)", () => {
  it("Bug 1: keys typingByRoom by socket.id and emits { id, username }[] so duplicate usernames do not collide", async () => {
    server = await startTestChatServer();
    const c1 = await server.connectClient({
      id: "u1",
      username: "Alex",
      avatarColor: "#6366f1",
    });
    const c2 = await server.connectClient({
      id: "u2",
      username: "Alex",
      avatarColor: "#ec4899",
    });

    await new Promise<void>((resolve) => {
      c1.emit("join_room", { roomId: "general" }, () => resolve());
    });
    await new Promise<void>((resolve) => {
      c2.emit("join_room", { roomId: "general" }, () => resolve());
    });

    const bothTypingPromise = waitForEvent<unknown[]>(c2, "typing_update");
    c1.emit("typing_start");
    await bothTypingPromise;

    const afterC2StartPromise = waitForEvent<unknown[]>(c2, "typing_update");
    c2.emit("typing_start");
    const bothTyping = await afterC2StartPromise;

    expect(bothTyping).toEqual(
      expect.arrayContaining([
        { id: c1.id, username: "Alex" },
        { id: c2.id, username: "Alex" },
      ])
    );

    const afterC1StopPromise = waitForEvent<unknown[]>(c2, "typing_update");
    c1.emit("typing_stop");
    const afterC1Stop = await afterC1StopPromise;

    expect(afterC1Stop).toEqual([{ id: c2.id, username: "Alex" }]);
  });

  it("Bug 2: returns an error ack when rejoining a custom room lost after restart so client can fall back to general", async () => {
    server = await startTestChatServer();
    const c1 = await server.connectClient({ id: "u-sam", username: "Sam" });

    const createAck = await new Promise<{ ok: boolean; room?: { id: string } }>(
      (resolve) => {
        c1.emit(
          "create_room",
          { name: "ephemeral", description: "Temp room" },
          resolve
        );
      }
    );
    expect(createAck.ok).toBe(true);

    const joinCustomAck = await new Promise<{ ok: boolean }>((resolve) => {
      c1.emit("join_room", { roomId: "ephemeral" }, resolve);
    });
    expect(joinCustomAck.ok).toBe(true);

    // Simulate server restart (in-memory custom rooms are wiped)
    await server.close();
    server = await startTestChatServer();
    const reconnected = await server.connectClient({
      id: "u-sam",
      username: "Sam",
    });

    const rejoinAck = await new Promise<{ ok: boolean; error?: string }>(
      (resolve) => {
        reconnected.emit("join_room", { roomId: "ephemeral" }, resolve);
      }
    );
    expect(rejoinAck.ok).toBe(false);
    expect(rejoinAck.error).toMatch(/does not exist/i);

    const fallbackAck = await new Promise<{ ok: boolean; roomId?: string }>(
      (resolve) => {
        reconnected.emit("join_room", { roomId: "general" }, resolve);
      }
    );
    expect(fallbackAck.ok).toBe(true);
    expect(fallbackAck.roomId).toBe("general");
  });

  it("Bug 3: clears typing indicator when switching rooms and rejects invalid room switch without leaving current room", async () => {
    server = await startTestChatServer();
    const c1 = await server.connectClient({ id: "u-t", username: "Taylor" });
    const c2 = await server.connectClient({ id: "u-j", username: "Jordan" });

    await new Promise<void>((resolve) => {
      c1.emit("join_room", { roomId: "general" }, () => resolve());
    });
    await new Promise<void>((resolve) => {
      c2.emit("join_room", { roomId: "general" }, () => resolve());
    });

    const typingStarted = waitForEvent<unknown[]>(c2, "typing_update");
    c1.emit("typing_start");
    await typingStarted;

    // Switching rooms clears c1's typing in #general
    const typingCleared = waitForEvent<unknown[]>(c2, "typing_update");
    const switchAck = await new Promise<{ ok: boolean; roomId?: string }>(
      (resolve) => {
        c1.emit("join_room", { roomId: "tech" }, resolve);
      }
    );
    expect(switchAck.ok).toBe(true);
    expect(await typingCleared).toEqual([]);

    // Invalid room switch returns error ack and keeps c1 in #tech
    const badSwitchAck = await new Promise<{ ok: boolean; error?: string }>(
      (resolve) => {
        c1.emit("join_room", { roomId: "nonexistent" }, resolve);
      }
    );
    expect(badSwitchAck.ok).toBe(false);
    expect(badSwitchAck.error).toMatch(/does not exist/i);
  });

  it("Bug 4: emits throttled room_counts on join/leave instead of full rooms_list, while keeping full rooms_list for create_room", async () => {
    server = await startTestChatServer({ roomCountsThrottleMs: 150 });
    const observer = await server.connectClient();
    const c1 = await server.connectClient();
    const c2 = await server.connectClient();

    await new Promise((r) => setTimeout(r, 30));

    const roomsListEvents: unknown[] = [];
    const roomCountsEvents: Record<string, number>[] = [];

    observer.on("rooms_list", (list: unknown) => roomsListEvents.push(list));
    observer.on("room_counts", (counts: Record<string, number>) =>
      roomCountsEvents.push(counts)
    );

    await Promise.all([
      new Promise<void>((resolve) =>
        c1.emit("join_room", { roomId: "general" }, () => resolve())
      ),
      new Promise<void>((resolve) =>
        c2.emit("join_room", { roomId: "general" }, () => resolve())
      ),
    ]);
    await new Promise<void>((resolve) =>
      c2.emit("join_room", { roomId: "tech" }, () => resolve())
    );

    await new Promise((r) => setTimeout(r, 250));

    expect(roomsListEvents.length).toBe(0);
    expect(roomCountsEvents.length).toBeGreaterThanOrEqual(1);
    expect(roomCountsEvents.length).toBeLessThanOrEqual(2);
    const latestCounts = roomCountsEvents[roomCountsEvents.length - 1];
    expect(latestCounts.general).toBe(1);
    expect(latestCounts.tech).toBe(1);

    // create_room MUST still broadcast full rooms_list
    const listAfterCreatePromise = waitForEvent<Array<{ id: string }>>(
      observer,
      "rooms_list"
    );
    await new Promise<void>((resolve) =>
      c1.emit(
        "create_room",
        { name: "announcements", description: "News" },
        () => resolve()
      )
    );
    const listAfterCreate = await listAfterCreatePromise;
    expect(listAfterCreate.some((r) => r.id === "announcements")).toBe(true);
  });

  it("Pagination: room_history returns latest 50 messages and load_more_history paginates older messages via cursor", async () => {
    server = await startTestChatServer({
      rateLimits: {
        send_message: { points: 100, duration: 10 },
      },
    });
    const sender = await server.connectClient({ username: "Poster" });
    await new Promise<void>((resolve) => {
      sender.emit("join_room", { roomId: "general" }, () => resolve());
    });

    for (let i = 1; i <= 60; i++) {
      await new Promise<void>((resolve) => {
        sender.emit("send_message", { content: `msg-${i}` }, () => resolve());
      });
    }

    const reader = await server.connectClient({ username: "Reader" });
    const historyPromise = waitForEvent<{
      roomId: string;
      messages: Array<{ id: string; content: string }>;
      hasMore: boolean;
      nextCursor: string | null;
    }>(reader, "room_history");

    await new Promise<void>((resolve) => {
      reader.emit("join_room", { roomId: "general" }, () => resolve());
    });

    const initial = await historyPromise;
    expect(initial.roomId).toBe("general");
    expect(initial.messages).toHaveLength(50);
    expect(initial.messages[0].content).toBe("msg-11");
    expect(initial.messages[49].content).toBe("msg-60");
    expect(initial.hasMore).toBe(true);
    expect(initial.nextCursor).toBe(initial.messages[0].id);

    const olderAck = await new Promise<{
      ok: boolean;
      messages?: Array<{ id: string; content: string }>;
      hasMore?: boolean;
      nextCursor?: string | null;
    }>((resolve) => {
      reader.emit(
        "load_more_history",
        { roomId: "general", cursor: initial.nextCursor! },
        resolve
      );
    });

    expect(olderAck.ok).toBe(true);
    expect(olderAck.messages).toHaveLength(11);
    expect(olderAck.messages![1].content).toBe("msg-1");
    expect(olderAck.messages![10].content).toBe("msg-10");
    expect(olderAck.hasMore).toBe(false);
    expect(olderAck.nextCursor).toBeNull();
  });
});
