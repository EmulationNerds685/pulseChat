"use client";

import { useMemo, type RefObject } from "react";
import { isOwnMessage } from "@/lib/chatUiHelpers";
import { groupTransformedMessages } from "@/lib/messageGrouping";
import { transformSystemMessages } from "@/lib/systemMessages";
import type { ChatMessage } from "@/types/chat";
import EmptyRoomState from "./EmptyRoomState";
import MessageItem from "./MessageItem";
import SystemMessage, { SystemSummaryPill } from "./SystemMessage";
import { MessageFeedSkeleton } from "./WorkspaceSkeleton";

export interface MessageFeedProps {
  feedRef: RefObject<HTMLDivElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  messages: ChatMessage[];
  currentUserId: string;
  currentUsername?: string;
  socketId: string | undefined;
  roomName: string;
  isPrivate: boolean;
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  loadingHistory?: boolean;
  onScroll: () => void;
  onLoadMore: () => void;
}

export default function MessageFeed({
  feedRef,
  messagesEndRef,
  messages,
  currentUserId,
  currentUsername,
  socketId,
  roomName,
  isPrivate,
  hasMoreHistory,
  loadingMoreHistory,
  loadingHistory = false,
  onScroll,
  onLoadMore,
}: MessageFeedProps) {
  const entries = useMemo(() => {
    const transformed = transformSystemMessages(messages, currentUsername);
    return groupTransformedMessages(transformed);
  }, [messages, currentUsername]);

  if (loadingHistory && messages.length === 0) {
    return <MessageFeedSkeleton />;
  }

  return (
    <div
      ref={feedRef}
      role="log"
      aria-live="polite"
      onScroll={onScroll}
      className="flex-1 overflow-y-auto px-4 py-5"
    >
      {hasMoreHistory && (
        <div className="flex justify-center pb-3">
          <button
            type="button"
            disabled={loadingMoreHistory}
            onClick={onLoadMore}
            className="rounded-full border border-border bg-surface/80 px-3 py-1 text-xs text-text-secondary hover:border-border-strong hover:text-text disabled:opacity-50 transition duration-fast cursor-pointer"
          >
            {loadingMoreHistory
              ? "Loading older messages…"
              : "Load older messages"}
          </button>
        </div>
      )}

      {messages.length === 0 ? (
        <EmptyRoomState roomName={roomName} isPrivate={isPrivate} />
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

            return (
              <MessageItem
                key={entry.message.id}
                message={entry.message}
                isMe={isOwnMessage(entry.message, currentUserId, socketId)}
                isFirstInGroup={entry.isFirstInGroup}
                isLastInGroup={entry.isLastInGroup}
              />
            );
          })}
        </div>
      )}

      <div ref={messagesEndRef} />
    </div>
  );
}
