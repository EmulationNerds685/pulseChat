"use client";

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  CornerUpLeft,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { Avatar, Button, IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import { isEmojiOnlyMessage } from "@/lib/messageContent";
import { formatFullTimestamp, formatMessageTime } from "@/lib/messageGrouping";
import type { ChatMessage, RoomReadState } from "@/types/chat";
import {
  ALLOWED_REACTION_EMOJIS,
  MAX_MESSAGE_LENGTH,
  MESSAGE_COLLAPSE_LENGTH,
} from "@/types/constants";
import MarkdownContent from "./MarkdownContent";
import MessageAttachments from "./MessageAttachments";
import SeenByIndicator from "./SeenByIndicator";
import SystemMessage from "./SystemMessage";

interface MessageAction {
  id: string;
  label: string;
  icon: ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

export interface MessageItemProps {
  message: ChatMessage;
  isMe: boolean;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  isLatestOwnMessage?: boolean;
  seenByReaders?: RoomReadState[];
  showReadReceipts?: boolean;
  isDirect?: boolean;
  currentUserId?: string;
  isRoomOwner?: boolean;
  isHighlighted?: boolean;
  mentionNamesById?: Record<string, string>;
  onRetryMessage?: (message: ChatMessage) => void;
  onReplyMessage?: (message: ChatMessage) => void;
  onEditMessage?: (
    messageId: string,
    content: string,
    mentionedUserIds?: string[]
  ) => Promise<string | null>;
  onRequestDeleteMessage?: (message: ChatMessage) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onJumpToMessage?: (messageId: string) => void;
}

function extractMentionedUserIds(
  text: string,
  mentionNamesById: Record<string, string> | undefined
): string[] {
  if (!mentionNamesById) return [];
  const ids: string[] = [];
  for (const [userId, name] of Object.entries(mentionNamesById)) {
    if (name && text.includes(`@${name}`)) {
      ids.push(userId);
    }
  }
  return ids;
}

function getBubbleCornerClasses(
  isMe: boolean,
  isFirstInGroup: boolean,
  isLastInGroup: boolean
): string {
  if (isMe) {
    if (isFirstInGroup && isLastInGroup) return "rounded-br-[4px]";
    if (isFirstInGroup) return "rounded-br-[4px]";
    if (isLastInGroup) return "rounded-tr-[4px]";
    return "rounded-r-[4px]";
  }
  if (isFirstInGroup && isLastInGroup) return "rounded-bl-[4px]";
  if (isFirstInGroup) return "rounded-bl-[4px]";
  if (isLastInGroup) return "rounded-tl-[4px]";
  return "rounded-l-[4px]";
}

function MessageItemComponent({
  message,
  isMe,
  isFirstInGroup = true,
  isLastInGroup = true,
  isLatestOwnMessage = false,
  seenByReaders = [],
  showReadReceipts = false,
  isDirect = false,
  currentUserId,
  isRoomOwner = false,
  isHighlighted = false,
  mentionNamesById,
  onRetryMessage,
  onReplyMessage,
  onEditMessage,
  onRequestDeleteMessage,
  onToggleReaction,
  onJumpToMessage,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [touchActive, setTouchActive] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerBelow, setPickerBelow] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const bubbleContainerRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isEditing) {
      const el = editTextareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [isEditing]);

  // Flip reaction picker below the message when there is not enough room above
  useLayoutEffect(() => {
    if (!pickerOpen) return;
    const bubbleEl = bubbleContainerRef.current;
    if (!bubbleEl) return;
    const bubbleRect = bubbleEl.getBoundingClientRect();
    const scrollRegion = bubbleEl.closest('[role="region"]');
    const regionTop = scrollRegion
      ? scrollRegion.getBoundingClientRect().top
      : 0;
    const spaceAbove = bubbleRect.top - regionTop;
    setPickerBelow(spaceAbove < 64 || bubbleRect.top < 110);
  }, [pickerOpen]);

  // Close popovers and mobile tap-active toolbar on outside tap/click
  useEffect(() => {
    if (!pickerOpen && !overflowOpen && !touchActive) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (pickerOpen && pickerRef.current && !pickerRef.current.contains(target)) {
        setPickerOpen(false);
      }
      if (
        overflowOpen &&
        overflowRef.current &&
        !overflowRef.current.contains(target)
      ) {
        setOverflowOpen(false);
      }
      if (touchActive && rowRef.current && !rowRef.current.contains(target)) {
        setTouchActive(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [pickerOpen, overflowOpen, touchActive]);

  const isDeleted = Boolean(message.deletedAt);
  const isSending = isMe && message.deliveryStatus === "sending";
  const isFailed = isMe && message.deliveryStatus === "failed";
  const canDelete = Boolean((isMe || isRoomOwner) && onRequestDeleteMessage);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(message.content);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }, [message.content]);

  const handleStartEdit = useCallback(() => {
    setEditDraft(message.content);
    setEditError(null);
    setIsEditing(true);
    setOverflowOpen(false);
    setPickerOpen(false);
  }, [message.content]);

  const handleCancelEdit = useCallback(() => {
    setIsEditing(false);
    setEditError(null);
    setEditDraft("");
  }, []);

  const handleSaveEdit = useCallback(async () => {
    if (!onEditMessage || editSaving) return;
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setEditError("Message cannot be empty.");
      return;
    }
    if (trimmed === message.content) {
      setIsEditing(false);
      return;
    }
    setEditSaving(true);
    setEditError(null);
    const mentionedIds = extractMentionedUserIds(trimmed, mentionNamesById);
    const err = await onEditMessage(message.id, trimmed, mentionedIds);
    setEditSaving(false);
    if (err) {
      setEditError(err);
    } else {
      setIsEditing(false);
    }
  }, [
    editDraft,
    editSaving,
    mentionNamesById,
    message.content,
    message.id,
    onEditMessage,
  ]);

  const actions: MessageAction[] = useMemo(() => {
    const list: MessageAction[] = [];
    if (onReplyMessage) {
      list.push({
        id: "reply",
        label: "Reply",
        icon: <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />,
        onSelect: () => {
          setOverflowOpen(false);
          onReplyMessage(message);
        },
      });
    }
    if (onToggleReaction) {
      list.push({
        id: "react",
        label: "Add reaction",
        icon: <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />,
        onSelect: () => {
          setOverflowOpen(false);
          setPickerOpen((v) => !v);
        },
      });
    }
    list.push({
      id: "copy",
      label: copied ? "Copied" : "Copy message",
      icon: copied ? (
        <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      ),
      onSelect: () => {
        setOverflowOpen(false);
        void handleCopy();
      },
    });
    if (isMe && onEditMessage) {
      list.push({
        id: "edit",
        label: "Edit message",
        icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
        onSelect: handleStartEdit,
      });
    }
    if (canDelete && onRequestDeleteMessage) {
      list.push({
        id: "delete",
        label: "Delete message",
        icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
        danger: true,
        onSelect: () => {
          setOverflowOpen(false);
          onRequestDeleteMessage(message);
        },
      });
    }
    return list;
  }, [
    canDelete,
    copied,
    handleCopy,
    handleStartEdit,
    isMe,
    message,
    onEditMessage,
    onReplyMessage,
    onRequestDeleteMessage,
    onToggleReaction,
  ]);

  const attachments = isDeleted ? [] : (message.attachments ?? []);
  const emojiOnly = useMemo(
    () =>
      !isDeleted &&
      !message.replyTo &&
      attachments.length === 0 &&
      isEmojiOnlyMessage(message.content),
    [attachments.length, isDeleted, message.content, message.replyTo]
  );

  const isLongMessage =
    !isDeleted && message.content.length > MESSAGE_COLLAPSE_LENGTH;
  const visibleContent =
    isLongMessage && !expanded
      ? `${message.content.slice(0, MESSAGE_COLLAPSE_LENGTH).trimEnd()}…`
      : message.content;

  if (message.type === "system") {
    return <SystemMessage message={message} />;
  }

  const timeLabel = formatMessageTime(message.timestamp);
  const fullTimestamp = formatFullTimestamp(message.timestamp);
  const editedTitle = message.editedAt
    ? `Edited ${formatFullTimestamp(message.editedAt)}`
    : undefined;
  const mentionsMe = Boolean(
    !isDeleted &&
    !isMe &&
    currentUserId &&
    message.mentionedUserIds?.includes(currentUserId)
  );
  const reactions = isDeleted ? [] : (message.reactions ?? []);
  const showToolbar = !isDeleted && !isSending && !isFailed && !isEditing;

  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDeleted || isEditing) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, pre, code, textarea")) return;
    const selection = window.getSelection?.();
    if (selection && selection.toString().length > 0) return;
    setTouchActive((prev) => !prev);
  };

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      if (pickerOpen) {
        e.stopPropagation();
        setPickerOpen(false);
        return;
      }
      if (overflowOpen) {
        e.stopPropagation();
        setOverflowOpen(false);
        return;
      }
      if (isEditing) {
        e.stopPropagation();
        handleCancelEdit();
        return;
      }
      setTouchActive(false);
      if (
        document.activeElement instanceof HTMLElement &&
        e.currentTarget.contains(document.activeElement)
      ) {
        document.activeElement.blur();
      }
    }
  };

  const handlePickerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setPickerOpen(false);
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const buttons = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>("button")
    );
    const currentIndex = buttons.indexOf(
      document.activeElement as HTMLButtonElement
    );
    if (currentIndex === -1 || buttons.length === 0) return;
    const nextIndex =
      e.key === "ArrowRight"
        ? (currentIndex + 1) % buttons.length
        : (currentIndex - 1 + buttons.length) % buttons.length;
    buttons[nextIndex]?.focus();
  };

  const handleOverflowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOverflowOpen(false);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    );
    const currentIndex = items.indexOf(
      document.activeElement as HTMLButtonElement
    );
    if (items.length === 0) return;
    const nextIndex =
      currentIndex === -1
        ? 0
        : e.key === "ArrowDown"
          ? (currentIndex + 1) % items.length
          : (currentIndex - 1 + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  const renderQuoteReply = () => {
    if (!message.replyTo) return null;
    const isDeletedOriginal = Boolean(
      message.replyTo.deleted || !message.replyTo.snippet
    );
    const fullSnippet = isDeletedOriginal
      ? "Original message was deleted"
      : message.replyTo.snippet;
    const canJump = Boolean(onJumpToMessage && !isDeletedOriginal);
    const quoteBody = (
      <>
        <span
          className={cn(
            "block min-w-0 text-2xs font-semibold truncate leading-normal",
            isMe ? "text-on-accent/90" : "text-text-secondary"
          )}
        >
          {message.replyTo.senderName}
        </span>
        <span
          className={cn(
            "block min-w-0 text-xs truncate leading-normal",
            isDeletedOriginal && "italic",
            isMe ? "text-on-accent/75" : "text-text-muted"
          )}
        >
          {fullSnippet}
        </span>
      </>
    );

    const quoteClasses = cn(
      "mb-1.5 block w-full min-w-0 max-w-full overflow-hidden text-left rounded-control border-l-2 px-2.5 py-1 transition duration-fast",
      isMe
        ? "border-on-accent/60 bg-canvas/20 hover:bg-canvas/30"
        : "border-accent bg-canvas/50 hover:bg-canvas/80"
    );

    if (canJump) {
      return (
        <button
          type="button"
          onClick={() => onJumpToMessage?.(message.replyTo!.id)}
          aria-label={`Jump to message from ${message.replyTo.senderName}`}
          title={fullSnippet}
          className={cn(quoteClasses, "cursor-pointer")}
        >
          {quoteBody}
        </button>
      );
    }

    return (
      <div title={fullSnippet} className={quoteClasses}>
        {quoteBody}
      </div>
    );
  };

  return (
    <div
      ref={rowRef}
      data-message-id={message.id}
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      className={cn(
        "group/msg relative flex items-start gap-2.5 rounded-bubble transition-colors duration-normal",
        isMe ? "flex-row-reverse" : "flex-row",
        isFirstInGroup ? "mt-3 first:mt-0" : "mt-0.5",
        isHighlighted && "bg-accent-soft/40 ring-2 ring-accent/60"
      )}
    >
      {/* Avatar gutter for other users only */}
      {!isMe && (
        <div className="w-8 shrink-0 flex justify-center">
          {isFirstInGroup && (
            <Avatar
              name={message.sender}
              color={message.avatarColor || "#6366f1"}
              image={message.avatarImage}
              avatarMode={message.avatarMode}
              size="md"
              decorative
            />
          )}
        </div>
      )}

      <div
        className={cn(
          "flex flex-col min-w-0 max-w-[82%] sm:max-w-[70%]",
          isMe ? "items-end" : "items-start"
        )}
      >
        {/* Sender name + timestamp on first message of other user's group */}
        {!isMe && isFirstInGroup && (
          <div className="flex items-baseline gap-2 mb-1 px-1 max-w-full">
            <span className="text-xs font-medium text-text-secondary truncate">
              {message.sender}
            </span>
            {timeLabel && (
              <time
                dateTime={message.timestamp}
                title={fullTimestamp}
                suppressHydrationWarning
                className="text-2xs font-mono text-text-muted shrink-0"
              >
                {timeLabel}
              </time>
            )}
          </div>
        )}

        <div
          className={cn(
            "relative flex items-center gap-1.5 max-w-full",
            isMe ? "flex-row-reverse" : "flex-row"
          )}
        >
          {/* Bubble + anchored reaction picker */}
          <div ref={bubbleContainerRef} className="relative min-w-0 max-w-full">
          {/* Tombstone, inline editor, emoji-only, or normal bubble */}
          {isDeleted ? (
            <div
              className={cn(
                "rounded-bubble border border-border/70 bg-surface px-3.5 py-2 text-sm italic text-text-muted",
                getBubbleCornerClasses(isMe, isFirstInGroup, isLastInGroup)
              )}
            >
              This message was deleted
            </div>
          ) : isEditing ? (
            <div className="w-full min-w-[220px] sm:min-w-[300px] rounded-bubble border border-accent bg-surface-raised p-2.5 text-text shadow-sm">
              <textarea
                ref={editTextareaRef}
                aria-label="Edit message"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    handleCancelEdit();
                  } else if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSaveEdit();
                  }
                }}
                rows={2}
                maxLength={MAX_MESSAGE_LENGTH}
                disabled={editSaving}
                className="w-full resize-none rounded-control border border-border bg-surface px-2.5 py-1.5 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              {editError && (
                <p role="alert" className="mt-1 text-2xs text-danger-text">
                  {editError}
                </p>
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-2xs text-text-muted">
                  Enter to save · Esc to cancel
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={editSaving}
                    onClick={handleCancelEdit}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={editSaving}
                    onClick={() => void handleSaveEdit()}
                  >
                    Save
                  </Button>
                </div>
              </div>
            </div>
          ) : emojiOnly ? (
            <div
              className={cn(
                "px-1 py-0.5 text-3xl leading-snug select-text",
                isSending && "opacity-70"
              )}
              title={fullTimestamp}
              suppressHydrationWarning
            >
              {message.content.trim()}
              {message.editedAt && (
                <span
                  title={editedTitle}
                  className="ml-1.5 align-middle text-2xs font-normal text-text-muted"
                >
                  (edited)
                </span>
              )}
            </div>
          ) : attachments.length > 0 && !visibleContent && !message.replyTo ? (
            <div
              className={cn(
                "min-w-0",
                isSending && "opacity-75",
                isFailed && "rounded-control ring-1 ring-danger"
              )}
              title={fullTimestamp}
              suppressHydrationWarning
            >
              <MessageAttachments
                attachments={attachments}
                isMe={isMe}
                standalone
              />
            </div>
          ) : (
            <div
              className={cn(
                "rounded-bubble px-3.5 py-2 text-sm leading-relaxed break-words [overflow-wrap:anywhere] min-w-0",
                getBubbleCornerClasses(isMe, isFirstInGroup, isLastInGroup),
                isMe
                  ? "bg-accent text-on-accent"
                  : mentionsMe
                    ? "bg-surface-raised border border-border border-l-2 border-l-accent text-text"
                    : "bg-surface-raised border border-border text-text",
                isSending && "opacity-75",
                isFailed && "ring-1 ring-danger"
              )}
            >
              {renderQuoteReply()}
              {visibleContent && (
                <MarkdownContent
                  content={visibleContent}
                  isMe={isMe}
                  mentionedUserIds={message.mentionedUserIds}
                  mentionNamesById={mentionNamesById}
                  currentUserId={currentUserId}
                />
              )}
              {attachments.length > 0 && (
                <MessageAttachments attachments={attachments} isMe={isMe} />
              )}
              {message.editedAt && (
                <span
                  title={editedTitle}
                  className={cn(
                    "ml-1.5 text-2xs",
                    isMe ? "text-on-accent/75" : "text-text-muted"
                  )}
                >
                  (edited)
                </span>
              )}
              {isLongMessage && (
                <div className="mt-2">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((v) => !v)}
                    className={cn(
                      "text-xs font-medium underline underline-offset-2 cursor-pointer transition duration-fast",
                      isMe
                        ? "text-on-accent/90 hover:text-on-accent"
                        : "text-accent-text hover:text-accent-hover"
                    )}
                  >
                    {expanded ? "Show less" : "Show more"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Reaction emoji picker popover anchored to the message bubble */}
          {pickerOpen && onToggleReaction && !isDeleted && (
            <div
              ref={pickerRef}
              role="dialog"
              aria-label="Choose a reaction"
              data-placement={pickerBelow ? "bottom" : "top"}
              onKeyDown={handlePickerKeyDown}
              className={cn(
                "absolute z-30 flex items-center gap-0.5 rounded-card border border-border bg-surface p-1 shadow-lg",
                pickerBelow ? "top-full mt-1.5" : "bottom-full mb-1.5",
                isMe ? "right-0" : "left-0"
              )}
            >
              {ALLOWED_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`React with ${emoji}`}
                  onClick={() => {
                    setPickerOpen(false);
                    onToggleReaction(message.id, emoji);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-control text-base hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition duration-fast cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          </div>

          {/* Hover / focus / touch action toolbar + per-message timestamp */}
          {showToolbar && (
            <div
              className={cn(
                "relative flex items-center gap-1 shrink-0 transition-opacity duration-fast",
                touchActive || pickerOpen || overflowOpen
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto group-focus-within/msg:opacity-100 group-focus-within/msg:pointer-events-auto"
              )}
            >
              {/* Desktop inline toolbar */}
              <div
                role="toolbar"
                aria-label="Message actions"
                className="hidden sm:inline-flex items-center rounded-control border border-border bg-surface p-0.5 shadow-sm"
              >
                {actions.map((action, idx) => (
                  <Fragment key={action.id}>
                    {action.danger && idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="mx-0.5 h-3.5 w-px bg-border"
                      />
                    )}
                    <IconButton
                      variant="ghost"
                      aria-label={action.label}
                      title={action.label}
                      onClick={action.onSelect}
                      className={cn(
                        "h-6 w-6 p-0",
                        action.danger &&
                          "hover:text-danger-text hover:bg-danger-soft focus-visible:text-danger-text focus-visible:bg-danger-soft"
                      )}
                    >
                      {action.icon}
                    </IconButton>
                  </Fragment>
                ))}
              </div>

              {/* Narrow-screen (<640px) overflow menu — 40px touch target, shown only when tapped/focused/open */}
              <div ref={overflowRef} className="relative sm:hidden">
                <IconButton
                  variant="ghost"
                  aria-label="More message actions"
                  aria-haspopup="menu"
                  aria-expanded={overflowOpen}
                  onClick={() => setOverflowOpen((v) => !v)}
                  className="h-10 w-10 p-0 rounded-control border border-border bg-surface shadow-sm"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </IconButton>

                {overflowOpen && (
                  <div
                    role="menu"
                    aria-label="Message actions"
                    onKeyDown={handleOverflowKeyDown}
                    className={cn(
                      "absolute bottom-full mb-1 z-30 min-w-[148px] rounded-card border border-border bg-surface p-1 shadow-lg",
                      isMe ? "right-0" : "left-0"
                    )}
                  >
                    {actions.map((action, idx) => (
                      <Fragment key={action.id}>
                        {action.danger && idx > 0 && (
                          <div
                            role="separator"
                            className="my-1 h-px bg-border"
                          />
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={action.onSelect}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-xs transition duration-fast cursor-pointer",
                            action.danger
                              ? "text-danger-text hover:bg-danger-soft focus-visible:bg-danger-soft"
                              : "text-text hover:bg-surface-raised"
                          )}
                        >
                          {action.icon}
                          <span>{action.label}</span>
                        </button>
                      </Fragment>
                    ))}
                  </div>
                )}
              </div>

              {timeLabel && (isMe || !isFirstInGroup) && (
                <time
                  dateTime={message.timestamp}
                  title={fullTimestamp}
                  suppressHydrationWarning
                  className="hidden sm:inline text-2xs font-mono text-text-muted px-0.5 shrink-0"
                >
                  {timeLabel}
                </time>
              )}
            </div>
          )}
        </div>

        {/* Reaction chips row */}
        {reactions.length > 0 && (
          <div
            className={cn(
              "mt-1 flex flex-wrap items-center gap-1",
              isMe ? "justify-end" : "justify-start"
            )}
          >
            {reactions.map((reaction) => {
              const label = `${reaction.emoji} ${reaction.count} ${reaction.count === 1 ? "reaction" : "reactions"
                }${reaction.reactedByMe ? ", including you" : ""}`;
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  aria-pressed={reaction.reactedByMe}
                  aria-label={label}
                  onClick={() => onToggleReaction?.(message.id, reaction.emoji)}
                  disabled={!onToggleReaction}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition duration-fast",
                    onToggleReaction && "cursor-pointer",
                    reaction.reactedByMe
                      ? "border-accent/60 bg-accent-soft text-accent-text"
                      : "border-border bg-surface-raised text-text-secondary hover:border-border-strong"
                  )}
                >
                  <span aria-hidden="true">{reaction.emoji}</span>
                  <span className="font-mono text-2xs tabular-nums">
                    {reaction.count}
                  </span>
                </button>
              );
            })}
            {onToggleReaction && (
              <button
                type="button"
                aria-label="Add reaction"
                aria-expanded={pickerOpen}
                aria-haspopup="dialog"
                onClick={() => setPickerOpen((v) => !v)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface text-text-muted hover:border-border-strong hover:text-text transition duration-fast cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Delivery status or Seen by line */}
        {isSending && (
          <span className="mt-1 px-1 h-5 inline-flex items-center text-2xs font-mono text-text-muted">
            Sending…
          </span>
        )}

        {isFailed && (
          <div className="mt-1 px-1 h-6 inline-flex items-center gap-2 text-2xs text-danger-text">
            <span className="inline-flex items-center gap-1">
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Failed</span>
            </span>
            {onRetryMessage && (
              <button
                type="button"
                onClick={() => onRetryMessage(message)}
                className="min-h-6 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-text hover:bg-surface-raised underline underline-offset-2 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {isMe &&
          (isLastInGroup || (isLatestOwnMessage && showReadReceipts)) &&
          !isSending &&
          !isFailed && (
            <div className="h-5 mt-1 flex items-center justify-end gap-1.5">
              {timeLabel && (
                <time
                  dateTime={message.timestamp}
                  title={fullTimestamp}
                  suppressHydrationWarning
                  className="text-2xs font-mono text-text-muted shrink-0"
                >
                  {timeLabel}
                </time>
              )}
              {isLatestOwnMessage && showReadReceipts && (
                <>
                  {timeLabel && (
                    <span
                      aria-hidden="true"
                      className="text-2xs text-text-muted"
                    >
                      ·
                    </span>
                  )}
                  <SeenByIndicator
                    readers={seenByReaders}
                    isDirect={isDirect}
                    inline
                  />
                </>
              )}
            </div>
          )}
      </div>

      <span className="sr-only" aria-live="polite">
        {copied
          ? "Message copied"
          : isFailed
            ? "Message failed to send. Retry available"
            : ""}
      </span>
    </div>
  );
}

const MessageItem = memo(MessageItemComponent);
export default MessageItem;
