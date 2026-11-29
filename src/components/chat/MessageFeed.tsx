"use client";

import type { RefObject } from "react";
import { isOwnMessage } from "@/lib/chatUiHelpers";
import type { ChatMessage } from "@/types/chat";
import EmptyRoomState from "./EmptyRoomState";
import MessageItem from "./MessageItem";

interface MessageFeedProps {
  feedRef: RefObject<HTMLDivElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  messages: ChatMessage[];
  currentUserId: string;
  socketId: string | undefined;
  roomName: string;
  isPrivate: boolean;
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  onScroll: () => void;
  onLoadMore: () => void;
}

export default function MessageFeed({
  feedRef,
  messagesEndRef,
  messages,
  currentUserId,
  socketId,
  roomName,
  isPrivate,
  hasMoreHistory,
  loadingMoreHistory,
  onScroll,
  onLoadMore,
}: MessageFeedProps) {
  return (
    <div
      ref={feedRef}
      role="log"
      aria-live="polite"
      onScroll={onScroll}
      className="flex-1 overflow-y-auto px-4 py-5 space-y-3"
    >
      {hasMoreHistory && (
        <div className="flex justify-center pb-2">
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
        messages.map((msg) => (
          <MessageItem
            key={msg.id}
            message={msg}
            isMe={isOwnMessage(msg, currentUserId, socketId)}
          />
        ))
      )}
      <div ref={messagesEndRef} />
    </div>
  );
}
