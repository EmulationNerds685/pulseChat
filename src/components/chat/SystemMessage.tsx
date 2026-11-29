"use client";

import type { ChatMessage } from "@/types/chat";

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

interface SystemMessageProps {
  message: ChatMessage;
}

export default function SystemMessage({ message }: SystemMessageProps) {
  return (
    <div className="flex justify-center py-1">
      <span className="inline-flex items-center gap-2 rounded-full bg-surface/90 border border-border px-3 py-1 text-xs text-text-secondary">
        <span>{message.content}</span>
        <span className="text-2xs font-mono text-text-muted">
          {formatTime(message.timestamp)}
        </span>
      </span>
    </div>
  );
}
