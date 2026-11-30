import { useCallback, useEffect, useRef, type RefObject } from "react";
import { isNearBottom } from "@/lib/chatUiHelpers";
import type { ChatMessage } from "@/types/chat";
import { SCROLL_BOTTOM_STICKY_THRESHOLD_PX } from "@/types/constants";

export interface UseReadReceiptsOptions {
  roomId: string;
  messages: ChatMessage[];
  connected: boolean;
  feedRef: RefObject<HTMLDivElement | null>;
  hasJumpToLatest: boolean;
  onMarkRead: (roomId: string, messageId: string) => void;
  onReachedBottom?: () => void;
}

export function useReadReceipts({
  roomId,
  messages,
  connected,
  feedRef,
  hasJumpToLatest,
  onMarkRead,
  onReachedBottom,
}: UseReadReceiptsOptions) {
  const lastMarkedRef = useRef<{ roomId: string; messageId: string } | null>(
    null
  );

  // Reset per-room tracking when switching rooms
  useEffect(() => {
    lastMarkedRef.current = null;
  }, [roomId]);

  const checkAndMarkRead = useCallback(() => {
    if (!connected || hasJumpToLatest) return;
    if (typeof document === "undefined") return;
    if (document.visibilityState !== "visible") return;
    if (typeof document.hasFocus === "function" && !document.hasFocus()) return;

    const feed = feedRef.current;
    if (feed && !isNearBottom(feed, SCROLL_BOTTOM_STICKY_THRESHOLD_PX)) {
      return;
    }

    onReachedBottom?.();

    // Find the newest persisted (non-sending, non-failed) message in the room
    let newestId: string | null = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.deliveryStatus === "sending" || m.deliveryStatus === "failed") {
        continue;
      }
      newestId = m.id;
      break;
    }

    if (!newestId) return;

    if (
      lastMarkedRef.current &&
      lastMarkedRef.current.roomId === roomId &&
      lastMarkedRef.current.messageId === newestId
    ) {
      return;
    }

    lastMarkedRef.current = { roomId, messageId: newestId };
    onMarkRead(roomId, newestId);
  }, [
    connected,
    hasJumpToLatest,
    feedRef,
    messages,
    roomId,
    onMarkRead,
    onReachedBottom,
  ]);

  // Run whenever messages, room, connection, or jump-pill state changes
  useEffect(() => {
    checkAndMarkRead();
  }, [checkAndMarkRead]);

  // Run when returning to the tab or focusing the window
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;

    const handleVisibilityOrFocus = () => {
      checkAndMarkRead();
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [checkAndMarkRead]);

  return { checkAndMarkRead };
}
