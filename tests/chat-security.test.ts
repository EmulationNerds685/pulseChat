import type { Socket as RawSocket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { resolveCorsOrigin } from "../src/server/cors";
import type { RateLimitedPayload } from "@/types/chat";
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

describe("Security hardening", () => {
  describe("CORS origin resolution", () => {
    it("parses comma-separated ALLOWED_ORIGINS", () => {
      expect(
        resolveCorsOrigin({
          allowedOriginsEnv: "https://chat.example.com, https://app.example.com ",
          isProduction: true,
        })
      ).toEqual(["https://chat.example.com", "https://app.example.com"]);
    });

    it("fails closed in production when ALLOWED_ORIGINS is unset or blank", () => {
      expect(
        resolveCorsOrigin({ allowedOriginsEnv: undefined, isProduction: true })
      ).toBe(false);
      expect(
        resolveCorsOrigin({ allowedOriginsEnv: "  ,  ", isProduction: true })
      ).toBe(false);
    });

    it("falls back to localhost origins in development when unset", () => {
      expect(
        resolveCorsOrigin({ allowedOriginsEnv: undefined, isProduction: false })
      ).toEqual(["http://localhost:3000", "http://127.0.0.1:3000"]);
    });
  });

  describe("Zod payload validation", () => {
    it("rejects invalid join_room, create_room, send_message, and typing_* payloads with ack errors", async () => {
      server = await startTestChatServer();
      const client = await server.connectClient({ username: "Alice" });
      const raw = client as unknown as RawSocket;

      const emitRaw = (event: string, payload?: unknown) =>
        new Promise<{ ok: boolean; error?: string }>((resolve) => {
          if (payload === undefined) {
            raw.emit(event, resolve);
          } else {
            raw.emit(event, payload, resolve);
          }
        });

      // join_room: empty roomId, invalid characters, overlong roomId
      const emptyRoom = await emitRaw("join_room", { roomId: "   " });
      expect(emptyRoom.ok).toBe(false);

      const invalidRoomChars = await emitRaw("join_room", {
        roomId: "bad room!",
      });
      expect(invalidRoomChars.ok).toBe(false);

      const overlongRoom = await emitRaw("join_room", {
        roomId: "a".repeat(25),
      });
      expect(overlongRoom.ok).toBe(false);

      // Join validly to test room/message/typing validation
      const okJoin = await emitRaw("join_room", { roomId: "general" });
      expect(okJoin.ok).toBe(true);

      // create_room: empty name, overlong description
      const badRoomName = await emitRaw("create_room", { name: "" });
      expect(badRoomName.ok).toBe(false);

      const badRoomDesc = await emitRaw("create_room", {
        name: "valid-room",
        description: "x".repeat(81),
      });
      expect(badRoomDesc.ok).toBe(false);
      expect(badRoomDesc.error).toMatch(/80/);

      // send_message: empty, wrong type, overlong
      const emptyMsg = await emitRaw("send_message", { content: "   " });
      expect(emptyMsg.ok).toBe(false);

      const nonStringMsg = await emitRaw("send_message", { content: 12345 });
      expect(nonStringMsg.ok).toBe(false);

      const overlongMsg = await emitRaw("send_message", {
        content: "m".repeat(2001),
      });
      expect(overlongMsg.ok).toBe(false);
      expect(overlongMsg.error).toMatch(/2000/);

      // typing_start / typing_stop: unexpected payload rejected
      const badTypingStart = await emitRaw("typing_start", { bogus: true });
      expect(badTypingStart.ok).toBe(false);
      expect(badTypingStart.error).toMatch(/typing/i);

      const badTypingStop = await emitRaw("typing_stop", "unexpected");
      expect(badTypingStop.ok).toBe(false);
      expect(badTypingStop.error).toMatch(/typing/i);
    });
  });

  describe("Per-socket rate limiting", () => {
    it("rate-limits send_message, create_room, join_room, and typing_start per socket and emits rate_limited", async () => {
      server = await startTestChatServer({
        rateLimits: {
          send_message: { points: 2, duration: 10 },
          create_room: { points: 1, duration: 10 },
          join_room: { points: 2, duration: 10 },
          typing_start: { points: 1, duration: 10 },
        },
      });

      const c1 = await server.connectClient({ id: "u1", username: "U1" });
      const c2 = await server.connectClient({ id: "u2", username: "U2" });

      // join_room: 2 allowed, 3rd rate-limited
      const j1 = await new Promise<{ ok: boolean }>((r) =>
        c1.emit("join_room", { roomId: "general" }, r)
      );
      const j2 = await new Promise<{ ok: boolean }>((r) =>
        c1.emit("join_room", { roomId: "tech" }, r)
      );
      expect(j1.ok).toBe(true);
      expect(j2.ok).toBe(true);

      const joinLimitEvent = waitForEvent<RateLimitedPayload>(
        c1,
        "rate_limited"
      );
      const j3 = await new Promise<{ ok: boolean; error?: string }>((r) =>
        c1.emit("join_room", { roomId: "design" }, r)
      );
      expect(j3.ok).toBe(false);
      expect(j3.error).toMatch(/rate limit/i);
      const joinLimited = await joinLimitEvent;
      expect(joinLimited.event).toBe("join_room");
      expect(joinLimited.retryAfterMs).toBeGreaterThan(0);

      // Per-socket isolation: c2 can still join cleanly
      const c2Join = await new Promise<{ ok: boolean }>((r) =>
        c2.emit("join_room", { roomId: "tech" }, r)
      );
      expect(c2Join.ok).toBe(true);

      // send_message: 2 allowed, 3rd rate-limited
      const m1 = await new Promise<{ ok: boolean }>((r) =>
        c1.emit("send_message", { content: "one" }, r)
      );
      const m2 = await new Promise<{ ok: boolean }>((r) =>
        c1.emit("send_message", { content: "two" }, r)
      );
      expect(m1.ok).toBe(true);
      expect(m2.ok).toBe(true);

      const msgLimitEvent = waitForEvent<RateLimitedPayload>(
        c1,
        "rate_limited"
      );
      const m3 = await new Promise<{ ok: boolean; error?: string }>((r) =>
        c1.emit("send_message", { content: "three" }, r)
      );
      expect(m3.ok).toBe(false);
      expect(m3.error).toMatch(/rate limit/i);
      expect((await msgLimitEvent).event).toBe("send_message");

      // create_room: 1 allowed, 2nd rate-limited
      const r1 = await new Promise<{ ok: boolean }>((r) =>
        c1.emit("create_room", { name: "room-a" }, r)
      );
      expect(r1.ok).toBe(true);

      const roomLimitEvent = waitForEvent<RateLimitedPayload>(
        c1,
        "rate_limited"
      );
      const r2 = await new Promise<{ ok: boolean; error?: string }>((r) =>
        c1.emit("create_room", { name: "room-b" }, r)
      );
      expect(r2.ok).toBe(false);
      expect((await roomLimitEvent).event).toBe("create_room");

      // typing_start: 1 allowed, 2nd rate-limited
      c1.emit("typing_start");
      const typingLimitEvent = waitForEvent<RateLimitedPayload>(
        c1,
        "rate_limited"
      );
      c1.emit("typing_start");
      expect((await typingLimitEvent).event).toBe("typing_start");
    });
  });
});
