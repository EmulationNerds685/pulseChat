"use client";

import { formatFullTimestamp, formatMessageTime } from "@/lib/messageGrouping";
import type { ChatMessage } from "@/types/chat";

interface SystemMessageProps {
  message: ChatMessage;
}

export default function SystemMessage({ message }: SystemMessageProps) {
  const timeLabel = formatMessageTime(message.timestamp);
  const fullTimestamp = formatFullTimestamp(message.timestamp);

  return (
    <div className="flex justify-center py-2">
      <span className="inline-flex items-center gap-2 rounded-full bg-surface/80 border border-border px-3 py-1 text-xs text-text-muted">
        <span>{message.content}</span>
        {timeLabel && (
          <time
            dateTime={message.timestamp}
            title={fullTimestamp}
            suppressHydrationWarning
            className="text-2xs font-mono text-text-muted"
          >
            {timeLabel}
          </time>
        )}
      </span>
    </div>
  );
}
