"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CornerUpLeft, ImagePlus, Info, RotateCcw, Send, X } from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";
import type { DraftAttachment } from "@/hooks/useImageUploads";
import { cn } from "@/lib/cn";
import type { MessageReplyPreview, RoomMemberSummary } from "@/types/chat";
import {
  ALLOWED_IMAGE_MIMES,
  COMPOSER_COUNTER_THRESHOLD,
  COMPOSER_MAX_HEIGHT_PX,
  MAX_MENTIONS_PER_MESSAGE,
  MAX_MESSAGE_LENGTH,
} from "@/types/constants";

export interface MessageComposerProps {
  connected: boolean;
  roomLabel: string;
  isDirect?: boolean;
  mentionCandidates?: RoomMemberSummary[];
  replyingTo?: MessageReplyPreview | null;
  uploadsEnabled?: boolean;
  draftAttachments?: DraftAttachment[];
  hasUploading?: boolean;
  uploadAnnouncement?: string;
  onAddFiles?: (files: FileList | File[]) => void;
  onRetryConfirm?: (localId: string) => void;
  onRemoveDraft?: (localId: string) => void;
  onClearDrafts?: () => void;
  onCancelReply?: () => void;
  onSearchMembers?: (query: string) => void;
  onSendMessage: (
    content: string,
    mentionedUserIds?: string[],
    replyToId?: string,
    attachmentIds?: string[]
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
  isDirect = false,
  mentionCandidates = [],
  replyingTo = null,
  uploadsEnabled = false,
  draftAttachments = [],
  hasUploading = false,
  uploadAnnouncement = "",
  onAddFiles,
  onRetryConfirm,
  onRemoveDraft,
  onClearDrafts,
  onCancelReply,
  onSearchMembers,
  onSendMessage,
  onDraftChange,
  onStopTyping,
}: MessageComposerProps) {
  const [draft, setDraft] = useState("");
  const [showFormatHint, setShowFormatHint] = useState(false);
  const [mentionTrigger, setMentionTrigger] = useState<MentionTrigger | null>(
    null
  );
  const [activeOptionIdx, setActiveOptionIdx] = useState(0);
  const [selectedMentions, setSelectedMentions] = useState<
    Array<{ userId: string; username: string }>
  >([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const shortcutHintId = useId();
  const formatHintId = useId();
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
    !isDirect &&
    connected &&
    mentionTrigger !== null &&
    filteredCandidates.length > 0;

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

    if (isDirect) {
      setMentionTrigger(null);
      return;
    }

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

  const readyAttachmentIds = useMemo(
    () =>
      draftAttachments
        .filter((d) => d.status === "ready" && d.attachment)
        .map((d) => d.attachment!.id),
    [draftAttachments]
  );

  const canSend =
    connected &&
    !hasUploading &&
    (draft.trim().length > 0 || readyAttachmentIds.length > 0);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!canSend) return;

    const validMentionIds = selectedMentions
      .filter((m) => trimmed.includes(`@${m.username}`))
      .map((m) => m.userId)
      .slice(0, MAX_MENTIONS_PER_MESSAGE);

    if (readyAttachmentIds.length > 0) {
      onSendMessage(
        trimmed,
        validMentionIds.length > 0 ? validMentionIds : undefined,
        replyingTo?.id,
        readyAttachmentIds
      );
      onClearDrafts?.();
      if (replyingTo?.id) onCancelReply?.();
    } else if (replyingTo?.id) {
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

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!uploadsEnabled || !connected || !onAddFiles) return;
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData?.items ?? [])) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      onAddFiles(files);
    }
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

        {uploadsEnabled && draftAttachments.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-border bg-surface-raised/40 px-3 py-2">
            {draftAttachments.map((att) => (
              <div
                key={att.localId}
                className={cn(
                  "relative flex items-center gap-2 rounded-control border p-1.5 pr-7 text-xs max-w-[240px]",
                  att.status === "error"
                    ? "border-danger/50 bg-danger-soft/40 text-danger-text"
                    : att.status === "verify-retry"
                      ? "border-warning/50 bg-warning-soft/40 text-warning-text"
                      : "border-border bg-surface text-text"
                )}
              >
                {att.previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={att.previewUrl}
                    alt={att.fileName}
                    className="h-10 w-10 rounded object-cover shrink-0 bg-canvas"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate font-medium text-2xs">{att.fileName}</p>
                  {att.status === "uploading" && (
                    <div className="mt-1 space-y-0.5">
                      <div className="h-1 w-24 overflow-hidden rounded-full bg-surface-raised">
                        <div
                          className="h-full bg-accent transition-all duration-fast"
                          style={{ width: `${att.progress}%` }}
                        />
                      </div>
                      <span className="font-mono text-2xs text-text-muted">
                        Uploading {att.progress}%
                      </span>
                    </div>
                  )}
                  {att.status === "verifying" && (
                    <span className="font-mono text-2xs text-text-muted">
                      Uploaded, verifying…
                    </span>
                  )}
                  {att.status === "verify-retry" && (
                    <div className="mt-0.5 space-y-1">
                      <p
                        role="alert"
                        className="text-2xs text-warning-text leading-tight"
                      >
                        Uploaded, verifying failed. {att.error || "Please retry."}
                      </p>
                      {onRetryConfirm && (
                        <button
                          type="button"
                          onClick={() => onRetryConfirm(att.localId)}
                          aria-label={`Retry verification for ${att.fileName}`}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs font-medium text-text bg-surface hover:bg-surface-raised border border-border cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                  {att.status === "ready" && (
                    <span className="text-2xs text-success">Ready</span>
                  )}
                  {att.status === "error" && (
                    <p
                      role="alert"
                      className="flex items-start gap-1 text-2xs text-danger-text leading-tight"
                    >
                      <AlertCircle
                        className="h-3 w-3 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{att.error || "Upload failed"}</span>
                    </p>
                  )}
                </div>
                {onRemoveDraft && (
                  <button
                    type="button"
                    aria-label={`Remove ${att.fileName}`}
                    onClick={() => onRemoveDraft(att.localId)}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-text-muted hover:bg-surface-raised hover:text-text cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 p-2">
          {uploadsEnabled && onAddFiles && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_IMAGE_MIMES.join(",")}
                multiple
                tabIndex={-1}
                aria-hidden="true"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onAddFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
              <IconButton
                variant="ghost"
                disabled={!connected}
                aria-label="Attach image"
                title="Attach image (PNG, JPEG, WebP, GIF · max 5 MB)"
                onClick={() => fileInputRef.current?.click()}
                className="h-10 w-10 shrink-0 rounded-xl p-0"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={draft}
            onChange={(e) =>
              handleChange(e.target.value, e.target.selectionStart)
            }
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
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
            {isDirect
              ? "Press Enter to send, Shift+Enter for a new line."
              : "Press Enter to send, Shift+Enter for a new line. Type @ to mention a member."}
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
              disabled={!canSend}
              aria-label="Send message"
              className="h-10 w-10 shrink-0 rounded-xl p-0"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pb-1.5">
          <button
            type="button"
            aria-expanded={showFormatHint}
            aria-controls={formatHintId}
            onClick={() => setShowFormatHint((v) => !v)}
            className="inline-flex items-center gap-1 text-2xs text-text-muted hover:text-text-secondary transition duration-fast cursor-pointer"
          >
            <Info className="h-3 w-3" aria-hidden="true" />
            <span>Formatting</span>
          </button>
        </div>

        {showFormatHint && (
          <div
            id={formatHintId}
            className="border-t border-border/70 bg-surface-raised/40 px-3 py-1.5 text-2xs text-text-secondary flex flex-wrap gap-x-3 gap-y-1"
          >
            <span>
              <code className="font-mono text-text">**bold**</code>
            </span>
            <span>
              <code className="font-mono text-text">*italic*</code>
            </span>
            <span>
              <code className="font-mono text-text">~~strike~~</code>
            </span>
            <span>
              <code className="font-mono text-text">`code`</code>
            </span>
            <span>
              <code className="font-mono text-text">```block```</code>
            </span>
            <span>
              <code className="font-mono text-text">&gt; quote</code>
            </span>
            <span>
              <code className="font-mono text-text">- list</code>
            </span>
          </div>
        )}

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

      <span className="sr-only" aria-live="polite">
        {uploadAnnouncement}
      </span>
    </div>
  );
}
