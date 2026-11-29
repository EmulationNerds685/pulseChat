"use client";

import { memo } from "react";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/types/chat";
import SystemMessage from "./SystemMessage";

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export interface MessageItemProps {
  message: ChatMessage;
  isMe: boolean;
}

function MessageItemComponent({ message, isMe }: MessageItemProps) {
  if (message.type === "system") {
    return <SystemMessage message={message} />;
  }

  return (
    <div
      className={cn(
        "flex items-end gap-2.5",
        isMe ? "flex-row-reverse" : "flex-row"
      )}
    >
      <Avatar
        name={message.sender}
        color={message.avatarColor || "#6366f1"}
        image={message.avatarImage}
        size="md"
      />

      <div
        className={cn(
          "flex flex-col max-w-[75%] sm:max-w-[65%]",
          isMe ? "items-end" : "items-start"
        )}
      >
        <div
          className={cn(
            "flex items-baseline gap-2 mb-1 px-1",
            isMe ? "flex-row-reverse" : "flex-row"
          )}
        >
          <span className="text-xs font-medium text-text-secondary">
            {isMe ? "You" : message.sender}
          </span>
          <span className="text-2xs font-mono text-text-muted">
            {formatTime(message.timestamp)}
          </span>
        </div>
        <div
          className={cn(
            "rounded-bubble px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
            isMe
              ? "bg-accent text-on-accent rounded-br-sm"
              : "bg-surface border border-border text-text rounded-bl-sm"
          )}
        >
          {message.content}
        </div>
      </div>
    </div>
  );
}

const MessageItem = memo(MessageItemComponent);
export default MessageItem;
