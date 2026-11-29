"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { IconButton } from "@/components/ui";
import { COMPOSER_MAX_HEIGHT_PX, MAX_MESSAGE_LENGTH } from "@/types/constants";

export interface MessageComposerProps {
  connected: boolean;
  roomLabel: string;
  onSendMessage: (content: string) => void;
  onDraftChange: (value: string) => void;
  onStopTyping: () => void;
}

export default function MessageComposer({
  connected,
  roomLabel,
  onSendMessage,
  onDraftChange,
  onStopTyping,
}: MessageComposerProps) {
  const [draft, setDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`;
  }, [draft]);

  const handleChange = (value: string) => {
    setDraft(value);
    onDraftChange(value);
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || !connected) return;
    onSendMessage(trimmed);
    setDraft("");
    onStopTyping();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex items-end gap-2 rounded-card border border-border bg-surface/90 p-2 focus-within:border-accent-hover/70 focus-within:ring-2 focus-within:ring-accent-soft transition duration-fast">
      <textarea
        ref={textareaRef}
        rows={1}
        maxLength={MAX_MESSAGE_LENGTH}
        value={draft}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={!connected}
        placeholder={
          connected
            ? `Message ${roomLabel}… (Enter to send)`
            : "Reconnecting to server…"
        }
        className="flex-1 resize-none overflow-y-auto bg-transparent px-2 py-1.5 text-sm text-text placeholder:text-text-muted focus:outline-none max-h-32"
      />
      <IconButton
        variant="primary"
        onClick={handleSend}
        disabled={!connected || !draft.trim()}
        aria-label="Send message"
        className="h-9 w-9 shrink-0 rounded-xl p-0"
      >
        <Send className="h-4 w-4" />
      </IconButton>
    </div>
  );
}
