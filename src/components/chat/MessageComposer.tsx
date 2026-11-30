"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CornerUpLeft, Send, X } from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { MessageReplyPreview, RoomMemberSummary } from "@/types/chat";
import {
  COMPOSER_COUNTER_THRESHOLD,
  COMPOSER_MAX_HEIGHT_PX,
  MAX_MENTIONS_PER_MESSAGE,
  MAX_MESSAGE_LENGTH,
} from "@/types/constants";

export interface MessageComposerProps {
  connected: boolean;
  roomLabel: string;
  mentionCandidates?: RoomMemberSummary[];
  replyingTo?: MessageReplyPreview | null;
  onCancelReply?: () => void;
  onSearchMembers?: (query: string) => void;
  onSendMessage: (
    content: string,
    mentionedUserIds?: string[],
    replyToId?: string
  ) => void;
  onDraftChange: (value: string) => void;
  onStopTyping: () => void;
}

const COUNTER_VISIBLE_AT = Math.floor(
  MAX_MESSAGE_LENGTH * COMPOSER_COUNTER_THRESHOLD
);

interface MentionTrigger {
  startIndex: number;
  endIndex: number;
  query: string;
}

function detectMentionTrigger(
  text: string,
  caretPos: number
): MentionTrigger | null {
  const beforeCaret = text.slice(0, caretPos);
  const match = /(^|\s)@([^\s@]{0,24})$/.exec(beforeCaret);
  if (!match) return null;
  const query = match[2];
  const atIndex = beforeCaret.length - query.length - 1;
  return {
    startIndex: atIndex,
    endIndex: caretPos,
    query,
  };
}

export default function MessageComposer({
  connected,
  roomLabel,
  mentionCandidates = [],
  replyingTo = null,
  onCancelReply,
  onSearchMembers,
  onSendMessage,
  onDraftChange,
  onStopTyping,
}: MessageComposerProps) {
  const [draft, setDraft] = useState("");
  const [mentionTrigger, setMentionTrigger] = useState<MentionTrigger | null>(
    null
  );
  const [activeOptionIdx, setActiveOptionIdx] = useState(0);
  const [selectedMentions, setSelectedMentions] = useState<
    Array<{ userId: string; username: string }>
  >([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);
  const shortcutHintId = useId();
  const listboxId = useId();

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`;
  }, [draft]);

  const filteredCandidates = useMemo(() => {
    if (!mentionTrigger) return [];
    const q = mentionTrigger.query.toLowerCase();
    const seen = new Set<string>();
    return mentionCandidates
      .filter((c) => {
        if (seen.has(c.userId)) return false;
        seen.add(c.userId);
        return !q || c.username.toLowerCase().startsWith(q);
      })
      .slice(0, 8);
  }, [mentionTrigger, mentionCandidates]);

  const mentionOpen =
    connected && mentionTrigger !== null && filteredCandidates.length > 0;

  useEffect(() => {
    setActiveOptionIdx(0);
  }, [mentionTrigger?.query, filteredCandidates.length]);

  useEffect(() => {
    if (replyingTo?.id) {
      textareaRef.current?.focus();
    }
  }, [replyingTo?.id]);

  const handleChange = (value: string, selectionStart?: number | null) => {
    setDraft(value);
    onDraftChange(value);

    const caret = selectionStart ?? value.length;
    const trigger = detectMentionTrigger(value, caret);
    setMentionTrigger(trigger);
    if (trigger && onSearchMembers) {
      onSearchMembers(trigger.query);
    }
  };

  const selectMention = (member: RoomMemberSummary) => {
    if (!mentionTrigger) return;
    const insertion = `@${member.username} `;
    const nextDraft =
      draft.slice(0, mentionTrigger.startIndex) +
      insertion +
      draft.slice(mentionTrigger.endIndex);

    setDraft(nextDraft);
    onDraftChange(nextDraft);
    setMentionTrigger(null);
    setSelectedMentions((prev) => {
      if (prev.some((m) => m.userId === member.userId)) return prev;
      if (prev.length >= MAX_MENTIONS_PER_MESSAGE) return prev;
      return [...prev, { userId: member.userId, username: member.username }];
    });

    const nextCaret = mentionTrigger.startIndex + insertion.length;
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || !connected) return;

    const validMentionIds = selectedMentions
      .filter((m) => trimmed.includes(`@${m.username}`))
      .map((m) => m.userId)
      .slice(0, MAX_MENTIONS_PER_MESSAGE);

    if (replyingTo?.id) {
      onSendMessage(
        trimmed,
        validMentionIds.length > 0 ? validMentionIds : undefined,
        replyingTo.id
      );
      onCancelReply?.();
    } else if (validMentionIds.length > 0) {
      onSendMessage(trimmed, validMentionIds);
    } else {
      onSendMessage(trimmed);
    }
    setDraft("");
    setMentionTrigger(null);
    setSelectedMentions([]);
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

    if (mentionOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveOptionIdx((i) => (i + 1) % filteredCandidates.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveOptionIdx(
          (i) => (i - 1 + filteredCandidates.length) % filteredCandidates.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = filteredCandidates[activeOptionIdx];
        if (chosen) selectMention(chosen);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionTrigger(null);
        return;
      }
    }

    if (e.key === "Escape" && replyingTo && onCancelReply) {
      e.preventDefault();
      onCancelReply();
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const showCounter = draft.length >= COUNTER_VISIBLE_AT;
  const atLimit = draft.length >= MAX_MESSAGE_LENGTH;
  const activeOptionId =
    mentionOpen && filteredCandidates[activeOptionIdx]
      ? `${listboxId}-opt-${filteredCandidates[activeOptionIdx].userId}`
      : undefined;

  return (
    <div className="relative">
      {mentionOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Mention a member"
          className="absolute left-0 right-0 bottom-full mb-2 z-30 max-h-56 overflow-y-auto rounded-card border border-border bg-surface p-1.5 shadow-2xl"
        >
          {filteredCandidates.map((member, index) => {
            const isActive = index === activeOptionIdx;
            return (
              <div
                key={member.userId}
                id={`${listboxId}-opt-${member.userId}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectMention(member);
                }}
                onMouseEnter={() => setActiveOptionIdx(index)}
                className={cn(
                  "flex items-center gap-2.5 rounded-control px-2.5 py-2 text-sm cursor-pointer transition duration-fast",
                  isActive
                    ? "bg-accent-soft text-text font-medium"
                    : "text-text-secondary hover:bg-surface-raised/60"
                )}
              >
                <Avatar
                  name={member.username}
                  color={member.avatarColor}
                  image={member.avatarImage}
                  avatarMode={member.avatarMode}
                  size="sm"
                  decorative
                />
                <span className="truncate">{member.username}</span>
              </div>
            );
          })}
        </div>
      )}

      <div
        role="combobox"
        aria-label={`Message ${roomLabel} composer`}
        aria-haspopup="listbox"
        aria-expanded={mentionOpen}
        aria-controls={mentionOpen ? listboxId : undefined}
        className={cn(
          "flex flex-col rounded-card border transition duration-fast",
          connected
            ? "border-border bg-surface focus-within:border-accent-hover/70 focus-within:ring-2 focus-within:ring-accent-soft"
            : "border-warning/30 bg-surface/60"
        )}
      >
        {replyingTo && (
          <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-raised/60 px-3 py-1.5 rounded-t-card">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <CornerUpLeft
                className="h-3.5 w-3.5 text-accent-text shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <span className="font-medium text-text">
                  Replying to {replyingTo.senderName}
                </span>
                {replyingTo.snippet && (
                  <p className="truncate text-text-muted text-2xs">
                    {replyingTo.snippet}
                  </p>
                )}
              </div>
            </div>
            {onCancelReply && (
              <IconButton
                variant="ghost"
                aria-label="Cancel reply"
                title="Cancel reply"
                onClick={onCancelReply}
                className="h-6 w-6 p-0 shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </IconButton>
            )}
          </div>
        )}

        <div className="flex items-end gap-2 p-2">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={draft}
            onChange={(e) =>
              handleChange(e.target.value, e.target.selectionStart)
            }
            onKeyDown={handleKeyDown}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            disabled={!connected}
            aria-autocomplete="list"
            aria-controls={mentionOpen ? listboxId : undefined}
            aria-activedescendant={activeOptionId}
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
            Press Enter to send, Shift+Enter for a new line. Type @ to mention a
            member.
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
            <span>
              Reconnecting… Messaging is paused until connection resumes.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
