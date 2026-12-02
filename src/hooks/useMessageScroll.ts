import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  getScrollBehavior,
  isNearBottom,
  isOwnMessage,
  shouldAutoScrollOnNewMessage,
} from "@/lib/chatUiHelpers";
import type { ChatMessage } from "@/types/chat";
import {
  SCROLL_BOTTOM_STICKY_THRESHOLD_PX,
  SCROLL_TOP_LOAD_THRESHOLD_PX,
} from "@/types/constants";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface UseMessageScrollOptions {
  currentRoomId: string;
  messages: ChatMessage[];
  currentUserId: string;
  socketId: string | undefined;
  otherTypingCount: number;
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  onLoadMoreHistory?: () => void;
}

export function useMessageScroll({
  currentRoomId,
  messages,
  currentUserId,
  socketId,
  otherTypingCount,
  hasMoreHistory,
  loadingMoreHistory,
  onLoadMoreHistory,
}: UseMessageScrollOptions) {
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const feedContentRef = useRef<HTMLDivElement | null>(null);
  const composerContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevScrollSnapshotRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
    firstMessageId: string | undefined;
  } | null>(null);
  const lastMessageIdRef = useRef<string | undefined>(undefined);
  const prevMessageCountRef = useRef(0);
  const hasScrolledInitialRef = useRef(false);

  // Reset scroll tracking when switching rooms
  useEffect(() => {
    hasScrolledInitialRef.current = false;
    isNearBottomRef.current = true;
    lastMessageIdRef.current = undefined;
    prevMessageCountRef.current = 0;
    setUnreadBelowCount(0);
  }, [currentRoomId]);

  // Preserve scroll position on prepend; smart auto-scroll on new messages
  useLayoutEffect(() => {
    const feed = feedRef.current;
    const snapshot = prevScrollSnapshotRef.current;
    const firstId = messages[0]?.id;

    if (
      feed &&
      snapshot &&
      firstId &&
      snapshot.firstMessageId &&
      firstId !== snapshot.firstMessageId
    ) {
      const heightDelta = feed.scrollHeight - snapshot.scrollHeight;
      feed.scrollTop = snapshot.scrollTop + heightDelta;
      prevScrollSnapshotRef.current = null;
      prevMessageCountRef.current = messages.length;
      return;
    }

    const latestMsg = messages[messages.length - 1];
    const latestId = latestMsg?.id;

    if (latestId && latestId !== lastMessageIdRef.current) {
      if (!hasScrolledInitialRef.current) {
        hasScrolledInitialRef.current = true;
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
        isNearBottomRef.current = true;
        setUnreadBelowCount(0);
      } else {
        const isOwn = isOwnMessage(latestMsg, currentUserId, socketId);
        if (
          shouldAutoScrollOnNewMessage({
            nearBottom: isNearBottomRef.current,
            isOwn,
          })
        ) {
          messagesEndRef.current?.scrollIntoView({
            behavior: getScrollBehavior(prefersReducedMotion()),
          });
          isNearBottomRef.current = true;
          setUnreadBelowCount(0);
        } else {
          const added = Math.max(
            1,
            messages.length - prevMessageCountRef.current
          );
          setUnreadBelowCount((c) => c + added);
        }
      }
    }

    lastMessageIdRef.current = latestId;
    prevMessageCountRef.current = messages.length;
  }, [messages, currentUserId, socketId]);

  // Scroll to bottom when typing indicator appears if near bottom
  useEffect(() => {
    if (otherTypingCount > 0) {
      const feed = feedRef.current;
      if (feed && isNearBottom(feed, SCROLL_BOTTOM_STICKY_THRESHOLD_PX)) {
        messagesEndRef.current?.scrollIntoView({
          behavior: getScrollBehavior(prefersReducedMotion()),
        });
      }
    }
  }, [otherTypingCount]);

  // Keep scroll pinned to bottom when near bottom and feed content, composer, or visualViewport resizes
  useEffect(() => {
    const pinToBottomIfNear = () => {
      const feed = feedRef.current;
      if (!feed || !isNearBottomRef.current) return;
      feed.scrollTop = feed.scrollHeight;
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(pinToBottomIfNear)
        : null;

    const feedContent = feedContentRef.current;
    const composer = composerContainerRef.current;
    if (observer) {
      if (feedContent) observer.observe(feedContent);
      if (composer) observer.observe(composer);
    }

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    vv?.addEventListener("resize", pinToBottomIfNear);

    return () => {
      observer?.disconnect();
      vv?.removeEventListener("resize", pinToBottomIfNear);
    };
  }, [currentRoomId]);

  const capturePrependSnapshot = useCallback(() => {
    const feed = feedRef.current;
    if (!feed) return;
    prevScrollSnapshotRef.current = {
      scrollHeight: feed.scrollHeight,
      scrollTop: feed.scrollTop,
      firstMessageId: messages[0]?.id,
    };
  }, [messages]);

  const handleJumpToLatest = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: getScrollBehavior(prefersReducedMotion()),
    });
    isNearBottomRef.current = true;
    setUnreadBelowCount(0);
  }, []);

  const handleFeedScroll = useCallback(() => {
    const feed = feedRef.current;
    if (!feed) return;

    const nearBottom = isNearBottom(feed, SCROLL_BOTTOM_STICKY_THRESHOLD_PX);
    isNearBottomRef.current = nearBottom;
    if (nearBottom && unreadBelowCount > 0) {
      setUnreadBelowCount(0);
    }

    if (!onLoadMoreHistory || !hasMoreHistory || loadingMoreHistory) {
      return;
    }
    if (feed.scrollTop < SCROLL_TOP_LOAD_THRESHOLD_PX) {
      prevScrollSnapshotRef.current = {
        scrollHeight: feed.scrollHeight,
        scrollTop: feed.scrollTop,
        firstMessageId: messages[0]?.id,
      };
      onLoadMoreHistory();
    }
  }, [
    unreadBelowCount,
    onLoadMoreHistory,
    hasMoreHistory,
    loadingMoreHistory,
    messages,
  ]);

  return {
    feedRef,
    feedContentRef,
    composerContainerRef,
    messagesEndRef,
    unreadBelowCount,
    handleFeedScroll,
    handleJumpToLatest,
    capturePrependSnapshot,
  };
}
