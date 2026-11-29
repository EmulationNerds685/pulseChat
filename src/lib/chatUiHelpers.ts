import type { ChatMessage } from "@/types/chat";
import { SCROLL_BOTTOM_STICKY_THRESHOLD_PX } from "@/types/constants";

export function isOwnMessage(
  msg: Pick<ChatMessage, "userId" | "senderId">,
  currentUserId: string,
  socketId?: string
): boolean {
  if (msg.userId) {
    return msg.userId === currentUserId;
  }
  return Boolean(socketId && msg.senderId === socketId);
}

export interface ScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

export function isNearBottom(
  metrics: ScrollMetrics,
  thresholdPx = SCROLL_BOTTOM_STICKY_THRESHOLD_PX
): boolean {
  return (
    metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight <=
    thresholdPx
  );
}

export function shouldAutoScrollOnNewMessage({
  nearBottom,
  isOwn,
}: {
  nearBottom: boolean;
  isOwn: boolean;
}): boolean {
  return isOwn || nearBottom;
}

export function getScrollBehavior(
  prefersReducedMotion: boolean
): ScrollBehavior {
  return prefersReducedMotion ? "auto" : "smooth";
}
