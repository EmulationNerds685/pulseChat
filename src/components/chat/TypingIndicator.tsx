"use client";

import type { TypingUser } from "@/types/chat";

export interface TypingIndicatorProps {
  otherTyping: TypingUser[];
}

export default function TypingIndicator({ otherTyping }: TypingIndicatorProps) {
  const typingText =
    otherTyping.length === 1
      ? `${otherTyping[0].username} is typing…`
      : otherTyping.length === 2
        ? `${otherTyping[0].username} and ${otherTyping[1].username} are typing…`
        : otherTyping.length > 2
          ? `${otherTyping[0].username} and ${otherTyping.length - 1} others are typing…`
          : null;

  return (
    <div aria-live="polite" className="h-5 mb-1 px-1 flex items-center">
      {typingText && (
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <span className="flex items-center gap-0.5" aria-hidden="true">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-text motion-safe:animate-bounce [animation-delay:0ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-accent-text motion-safe:animate-bounce [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-accent-text motion-safe:animate-bounce [animation-delay:300ms]" />
          </span>
          <span>{typingText}</span>
        </div>
      )}
    </div>
  );
}
