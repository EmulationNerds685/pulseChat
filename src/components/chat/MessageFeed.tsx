"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { isOwnMessage } from "@/lib/chatUiHelpers";
import { groupTransformedMessages } from "@/lib/messageGrouping";
import { getReadersForMessage } from "@/lib/seenBy";
import { transformSystemMessages } from "@/lib/systemMessages";
import type { ChatMessage, RoomReadState } from "@/types/chat";
import EmptyRoomState from "./EmptyRoomState";
import MessageItem from "./MessageItem";
import SystemMessage, { SystemSummaryPill } from "./SystemMessage";
import { MessageFeedSkeleton } from "./WorkspaceSkeleton";

const ANNOUNCE_MAX_LENGTH = 160;

function formatAnnouncement(msg: ChatMessage): string {
  const clean = msg.content.replace(/\s+/g, " ").trim();
  const truncated =
    clean.length > ANNOUNCE_MAX_LENGTH
      ? `${clean.slice(0, ANNOUNCE_MAX_LENGTH)}…`
      : clean;
  return `${msg.sender}: ${truncated}`;
}

export interface MessageFeedProps {
  feedRef: RefObject<HTMLDivElement | null>;
  feedContentRef?: RefObject<HTMLDivElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  messages: ChatMessage[];
  currentUserId: string;
  currentUsername?: string;
  socketId: string | undefined;
  roomName: string;
  isPrivate: boolean;
  isDirect?: boolean;
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  loadingHistory?: boolean;
  dimmed?: boolean;
  unreadDividerMessageId?: string | null;
  readStates?: RoomReadState[];
  showReadReceipts?: boolean;
  isRoomOwner?: boolean;
  highlightedMessageId?: string | null;
  mentionNamesById?: Record<string, string>;
  onRetryMessage?: (message: ChatMessage) => void;
  onReplyMessage?: (message: ChatMessage) => void;
  onEditMessage?: (
    messageId: string,
    content: string,
    mentionedUserIds?: string[]
  ) => Promise<string | null>;
  onRequestDeleteMessage?: (message: ChatMessage) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  onScroll: () => void;
  onLoadMore: () => void;
}

export default function MessageFeed({
  feedRef,
  feedContentRef,
  messagesEndRef,
  messages,
  currentUserId,
  currentUsername,
  socketId,
  roomName,
  isPrivate,
  isDirect = false,
  hasMoreHistory,
  loadingMoreHistory,
  loadingHistory = false,
  dimmed = false,
  unreadDividerMessageId = null,
  readStates = [],
  showReadReceipts = false,
  isRoomOwner = false,
  highlightedMessageId = null,
  mentionNamesById,
  onRetryMessage,
  onReplyMessage,
  onEditMessage,
  onRequestDeleteMessage,
  onToggleReaction,
  onJumpToMessage,
  onScroll,
  onLoadMore,
}: MessageFeedProps) {
  const [announcements, setAnnouncements] = useState<
    Array<{ id: string; text: string }>
  >([]);
  const initializedRoomRef = useRef<string | null>(null);
  const lastTailIdRef = useRef<string | undefined>(undefined);

  // Reset announcement tracking on room change
  useEffect(() => {
    initializedRoomRef.current = null;
    lastTailIdRef.current = undefined;
    setAnnouncements([]);
  }, [roomName]);

  // Announce ONLY newly appended messages from other users (never initial load, prepends, or own messages)
  useEffect(() => {
    const tail = messages[messages.length - 1];
    if (!tail) return;

    if (initializedRoomRef.current !== roomName) {
      initializedRoomRef.current = roomName;
      lastTailIdRef.current = tail.id;
      return;
    }

    if (tail.id !== lastTailIdRef.current) {
      lastTailIdRef.current = tail.id;
      if (
        tail.type === "message" &&
        !tail.deletedAt &&
        !isOwnMessage(tail, currentUserId, socketId)
      ) {
        setAnnouncements((prev) => [
          ...prev.slice(-4),
          { id: tail.id, text: formatAnnouncement(tail) },
        ]);
      }
    }
  }, [messages, roomName, currentUserId, socketId]);

  const entries = useMemo(() => {
    const transformed = transformSystemMessages(messages, currentUsername, {
      isPrivate,
    });
    return groupTransformedMessages(transformed);
  }, [messages, currentUsername, isPrivate]);

  const latestOwnMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (
        m.type === "message" &&
        m.deliveryStatus !== "sending" &&
        m.deliveryStatus !== "failed" &&
        isOwnMessage(m, currentUserId, socketId)
      ) {
        return m.id;
      }
    }
    return null;
  }, [messages, currentUserId, socketId]);

  const latestOwnReaders = useMemo(() => {
    if (!latestOwnMessageId || !showReadReceipts) return [];
    return getReadersForMessage(
      messages,
      latestOwnMessageId,
      readStates,
      currentUserId
    );
  }, [messages, latestOwnMessageId, readStates, currentUserId, showReadReceipts]);

  if (loadingHistory && messages.length === 0) {
    return <MessageFeedSkeleton />;
  }

  return (
    <>
      {/* Dedicated screen-reader live log for incoming messages from others */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="New messages"
        className="sr-only"
      >
        {announcements.map((item) => (
          <p key={item.id}>{item.text}</p>
        ))}
      </div>

      <div
        ref={feedRef}
        role="region"
        aria-label="Messages"
        onScroll={onScroll}
        className="flex-1 overflow-y-auto px-4 pt-5 pb-7"
      >
        <div
          ref={feedContentRef}
          className={
            dimmed
              ? "mx-auto w-full max-w-[820px] min-h-full flex flex-col opacity-75 transition-opacity duration-fast"
              : "mx-auto w-full max-w-[820px] min-h-full flex flex-col transition-opacity duration-fast"
          }
        >
        {hasMoreHistory && (
          <div className="flex justify-center pb-3">
            <button
              type="button"
              disabled={loadingMoreHistory}
              onClick={onLoadMore}
              className="min-h-8 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs text-text-secondary hover:border-border-strong hover:text-text disabled:opacity-50 transition duration-fast cursor-pointer"
            >
              {loadingMoreHistory
                ? "Loading older messages…"
                : "Load older messages"}
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <EmptyRoomState
            roomName={roomName}
            isPrivate={isPrivate}
            isDirect={isDirect}
          />
        ) : (
          <div className="flex flex-col">
            {entries.map((entry) => {
              if (entry.kind === "date") {
                return (
                  <div
                    key={entry.key}
                    role="separator"
                    aria-label={entry.label}
                    suppressHydrationWarning
                    className="flex items-center gap-3 my-4 first:mt-0"
                  >
                    <div className="h-px flex-1 bg-border" />
                    <span
                      suppressHydrationWarning
                      className="rounded-full border border-border bg-surface px-3 py-0.5 text-2xs font-medium text-text-muted"
                    >
                      {entry.label}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                );
              }

              if (entry.kind === "system-summary") {
                return (
                  <SystemSummaryPill
                    key={entry.id}
                    label={entry.label}
                    timestamp={entry.timestamp}
                    items={entry.items}
                  />
                );
              }

              if (entry.kind === "system") {
                return (
                  <SystemMessage
                    key={entry.message.id}
                    message={entry.message}
                  />
                );
              }

              const showUnreadDivider =
                Boolean(unreadDividerMessageId) &&
                entry.message.id === unreadDividerMessageId;
              const isMe = isOwnMessage(entry.message, currentUserId, socketId);
              const isLatestOwn =
                isMe && entry.message.id === latestOwnMessageId;

              return (
                <Fragment key={entry.message.id}>
                  {showUnreadDivider && (
                    <div
                      role="separator"
                      aria-label="Unread messages"
                      className="flex items-center gap-3 my-3"
                    >
                      <div className="h-px flex-1 bg-accent/50" />
                      <span className="rounded-full border border-accent-hover/40 bg-accent-soft px-2.5 py-0.5 text-2xs font-semibold text-accent-text">
                        Unread
                      </span>
                      <div className="h-px flex-1 bg-accent/50" />
                    </div>
                  )}
                  <MessageItem
                    message={entry.message}
                    isMe={isMe}
                    isFirstInGroup={entry.isFirstInGroup}
                    isLastInGroup={entry.isLastInGroup}
                    isLatestOwnMessage={isLatestOwn}
                    seenByReaders={isLatestOwn ? latestOwnReaders : undefined}
                    showReadReceipts={showReadReceipts}
                    isDirect={isDirect}
                    currentUserId={currentUserId}
                    isRoomOwner={isRoomOwner}
                    isHighlighted={highlightedMessageId === entry.message.id}
                    mentionNamesById={mentionNamesById}
                    onRetryMessage={onRetryMessage}
                    onReplyMessage={onReplyMessage}
                    onEditMessage={onEditMessage}
                    onRequestDeleteMessage={onRequestDeleteMessage}
                    onToggleReaction={onToggleReaction}
                    onJumpToMessage={onJumpToMessage}
                  />
                </Fragment>
              );
            })}
          </div>
        )}

        <div ref={messagesEndRef} />
        </div>
      </div>
    </>
  );
}
