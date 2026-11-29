import { describe, expect, it } from "vitest";
import { InMemoryPresenceStore } from "../src/server/presence";
import { checkReadiness } from "../src/server/readiness";

describe("Readiness probe (/readyz)", () => {
  it("returns ready when both DB and Redis checks succeed", async () => {
    const res = await checkReadiness({
      checkDb: async () => true,
      checkRedis: async () => true,
    });
    expect(res).toEqual({
      ok: true,
      status: "ready",
      checks: { db: "ok", redis: "ok" },
    });
  });

  it("returns skipped for unconfigured dependencies", async () => {
    const res = await checkReadiness({
      checkDb: async () => true,
    });
    expect(res).toEqual({
      ok: true,
      status: "ready",
      checks: { db: "ok", redis: "skipped" },
    });
  });

  it("returns not_ready when DB or Redis fails or throws", async () => {
    const dbDown = await checkReadiness({
      checkDb: async () => {
        throw new Error("Connection refused");
      },
      checkRedis: async () => true,
    });
    expect(dbDown).toEqual({
      ok: false,
      status: "not_ready",
      checks: { db: "error", redis: "ok" },
    });

    const redisDown = await checkReadiness({
      checkDb: async () => true,
      checkRedis: async () => false,
    });
    expect(redisDown).toEqual({
      ok: false,
      status: "not_ready",
      checks: { db: "ok", redis: "error" },
    });
  });
});

describe("InMemoryPresenceStore", () => {
  it("tracks room presence and typing state per socket", async () => {
    const presence = new InMemoryPresenceStore();
    await presence.setUser({
      id: "sock-1",
      userId: "u-1",
      username: "Alice",
      avatarColor: "#6366f1",
      roomId: "general",
    });

    expect(await presence.getRoomUserCount("general")).toBe(1);
    expect(await presence.setTyping("general", "sock-1", "Alice")).toBe(true);
    expect(await presence.getTypingUsers("general")).toEqual([
      { id: "sock-1", username: "Alice" },
    ]);

    await presence.clearRoomTyping("general");
    expect(await presence.getTypingUsers("general")).toEqual([]);

    await presence.deleteUser("sock-1");
    expect(await presence.getRoomUserCount("general")).toBe(0);
  });
});
