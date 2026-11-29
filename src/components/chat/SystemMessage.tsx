"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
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

export interface SystemSummaryPillProps {
  label: string;
  timestamp: string;
  items: ChatMessage[];
}

export function SystemSummaryPill({
  label,
  timestamp,
  items,
}: SystemSummaryPillProps) {
  const [expanded, setExpanded] = useState(false);
  const timeLabel = formatMessageTime(timestamp);
  const fullTimestamp = formatFullTimestamp(timestamp);

  return (
    <div className="flex flex-col items-center py-2">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 hover:bg-surface-raised/80 border border-border px-3 py-1 text-xs text-text-muted hover:text-text-secondary transition duration-fast cursor-pointer"
      >
        <span>{label}</span>
        {timeLabel && (
          <time
            dateTime={timestamp}
            title={fullTimestamp}
            suppressHydrationWarning
            className="text-2xs font-mono text-text-muted"
          >
            {timeLabel}
          </time>
        )}
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="mt-1.5 flex flex-col items-center gap-0.5">
          {items.map((item) => (
            <SystemMessage key={item.id} message={item} />
          ))}
        </div>
      )}
    </div>
  );
}
