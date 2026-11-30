"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  COMPOSER_COUNTER_THRESHOLD,
  COMPOSER_MAX_HEIGHT_PX,
  MAX_MESSAGE_LENGTH,
} from "@/types/constants";

export interface MessageComposerProps {
  connected: boolean;
  roomLabel: string;
  onSendMessage: (content: string) => void;
  onDraftChange: (value: string) => void;
  onStopTyping: () => void;
}

const COUNTER_VISIBLE_AT = Math.floor(
  MAX_MESSAGE_LENGTH * COMPOSER_COUNTER_THRESHOLD
);

export default function MessageComposer({
  connected,
  roomLabel,
  onSendMessage,
  onDraftChange,
  onStopTyping,
}: MessageComposerProps) {
  const [draft, setDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);
  const shortcutHintId = useId();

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
    if (
      isComposingRef.current ||
      e.nativeEvent.isComposing ||
      e.keyCode === 229
    ) {
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const showCounter = draft.length >= COUNTER_VISIBLE_AT;
  const atLimit = draft.length >= MAX_MESSAGE_LENGTH;

  return (
    <div
      className={cn(
        "flex flex-col rounded-card border transition duration-fast",
        connected
          ? "border-border bg-surface focus-within:border-accent-hover/70 focus-within:ring-2 focus-within:ring-accent-soft"
          : "border-warning/30 bg-surface/60"
      )}
    >
      <div className="flex items-end gap-2 p-2">
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          value={draft}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
          }}
          disabled={!connected}
          aria-label={
            connected ? `Message ${roomLabel}` : "Reconnecting to server"
          }
          aria-describedby={shortcutHintId}
          placeholder={
            connected
              ? `Message ${roomLabel}… (Enter to send)`
              : "Reconnecting…"
          }
          className={cn(
            "flex-1 resize-none overflow-y-auto bg-transparent px-2 py-1.5 text-sm leading-relaxed text-text placeholder:text-text-muted focus:outline-none max-h-48",
            !connected && "cursor-not-allowed opacity-70"
          )}
        />
        <span id={shortcutHintId} className="sr-only">
          Press Enter to send, Shift+Enter for a new line.
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {showCounter && (
            <span
              aria-live="polite"
              className={cn(
                "font-mono text-2xs tabular-nums",
                atLimit ? "text-danger-text font-medium" : "text-text-muted"
              )}
            >
              {draft.length}/{MAX_MESSAGE_LENGTH}
            </span>
          )}

          <IconButton
            variant="primary"
            onClick={handleSend}
            disabled={!connected || !draft.trim()}
            aria-label="Send message"
            className="h-10 w-10 shrink-0 rounded-xl p-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      {!connected && (
        <div className="flex items-center gap-2 border-t border-warning/20 bg-warning-soft px-3 py-1.5 text-xs text-warning-text rounded-b-card">
          <span
            className="h-1.5 w-1.5 rounded-full bg-warning shrink-0"
            aria-hidden="true"
          />
          <span>Reconnecting… Messaging is paused until connection resumes.</span>
        </div>
      )}
    </div>
  );
}
