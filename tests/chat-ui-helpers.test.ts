import { describe, expect, it } from "vitest";
import {
  getScrollBehavior,
  isNearBottom,
  isOwnMessage,
  shouldAutoScrollOnNewMessage,
} from "@/lib/chatUiHelpers";

describe("chatUiHelpers", () => {
  describe("isOwnMessage", () => {
    it("matches by userId when present (persisted history and live messages)", () => {
      expect(
        isOwnMessage({ userId: "user-1", senderId: undefined }, "user-1", "s-1")
      ).toBe(true);
      expect(
        isOwnMessage({ userId: "user-2", senderId: "s-1" }, "user-1", "s-1")
      ).toBe(false);
    });

    it("falls back to socketId only when userId is absent", () => {
      expect(
        isOwnMessage({ userId: undefined, senderId: "s-1" }, "user-1", "s-1")
      ).toBe(true);
      expect(
        isOwnMessage({ userId: undefined, senderId: "s-2" }, "user-1", "s-1")
      ).toBe(false);
      expect(
        isOwnMessage({ userId: undefined, senderId: undefined }, "user-1", "s-1")
      ).toBe(false);
    });
  });

  describe("scroll helpers", () => {
    it("detects when scroll position is within bottom threshold", () => {
      expect(
        isNearBottom({ scrollHeight: 1000, scrollTop: 500, clientHeight: 400 })
      ).toBe(true); // 100px from bottom <= 120px
      expect(
        isNearBottom({ scrollHeight: 1000, scrollTop: 480, clientHeight: 400 })
      ).toBe(true); // exactly 120px from bottom
      expect(
        isNearBottom({ scrollHeight: 1000, scrollTop: 400, clientHeight: 400 })
      ).toBe(false); // 200px from bottom > 120px
    });

    it("auto-scrolls when near bottom or own message, otherwise holds position", () => {
      expect(
        shouldAutoScrollOnNewMessage({ nearBottom: true, isOwn: false })
      ).toBe(true);
      expect(
        shouldAutoScrollOnNewMessage({ nearBottom: false, isOwn: true })
      ).toBe(true);
      expect(
        shouldAutoScrollOnNewMessage({ nearBottom: false, isOwn: false })
      ).toBe(false);
    });

    it("returns instant scroll behavior when prefers-reduced-motion is enabled", () => {
      expect(getScrollBehavior(true)).toBe("auto");
      expect(getScrollBehavior(false)).toBe("smooth");
    });
  });
});
