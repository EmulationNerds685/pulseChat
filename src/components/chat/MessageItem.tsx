"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  isEmojiOnlyMessage,
  parseMessageContent,
  type MessageSegment,
} from "@/lib/messageContent";
import { formatFullTimestamp, formatMessageTime } from "@/lib/messageGrouping";
import type { ChatMessage } from "@/types/chat";
import { MESSAGE_COLLAPSE_LENGTH } from "@/types/constants";
import SystemMessage from "./SystemMessage";

interface MessageAction {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
}

export interface MessageItemProps {
  message: ChatMessage;
  isMe: boolean;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
}

function CodeBlockCard({
  code,
  language,
}: {
  code: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopyCode = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }, [code]);

  return (
    <div className="my-1.5 rounded-control border border-border bg-canvas/80 text-text overflow-hidden text-left">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-raised/80 px-3 py-1.5">
        <span className="font-mono text-2xs text-text-muted">
          {language ?? "code"}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          aria-label={copied ? "Code copied" : "Copy code"}
          className="min-h-6 min-w-6 inline-flex items-center gap-1 rounded-control px-2 py-0.5 text-2xs font-medium text-text-secondary hover:bg-surface hover:text-text transition duration-fast cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-success" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-text">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderSegments(segments: MessageSegment[], isMe: boolean) {
  return segments.map((seg, idx) => {
    if (seg.type === "code-block") {
      return (
        <CodeBlockCard
          key={idx}
          code={seg.content}
          language={seg.language}
        />
      );
    }
    if (seg.type === "inline-code") {
      return (
        <code
          key={idx}
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-xs",
            isMe
              ? "bg-canvas/25 text-on-accent"
              : "bg-canvas/70 border border-border text-text"
          )}
        >
          {seg.content}
        </code>
      );
    }
    return <span key={idx}>{seg.content}</span>;
  });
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
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [touchActive, setTouchActive] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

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

  const actions: MessageAction[] = useMemo(
    () => [
      {
        id: "copy",
        label: copied ? "Copied" : "Copy message",
        icon: copied ? (
          <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        ),
        onSelect: () => {
          void handleCopy();
        },
      },
    ],
    [copied, handleCopy]
  );

  const emojiOnly = useMemo(
    () => isEmojiOnlyMessage(message.content),
    [message.content]
  );

  const isLongMessage = message.content.length > MESSAGE_COLLAPSE_LENGTH;
  const visibleContent =
    isLongMessage && !expanded
      ? `${message.content.slice(0, MESSAGE_COLLAPSE_LENGTH).trimEnd()}…`
      : message.content;

  const segments = useMemo(
    () => (emojiOnly ? [] : parseMessageContent(visibleContent)),
    [emojiOnly, visibleContent]
  );

  if (message.type === "system") {
    return <SystemMessage message={message} />;
  }

  const timeLabel = formatMessageTime(message.timestamp);
  const fullTimestamp = formatFullTimestamp(message.timestamp);

  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, pre, code")) return;
    const selection = window.getSelection?.();
    if (selection && selection.toString().length > 0) return;
    setTouchActive((prev) => !prev);
  };

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      setTouchActive(false);
      if (
        document.activeElement instanceof HTMLElement &&
        e.currentTarget.contains(document.activeElement)
      ) {
        document.activeElement.blur();
      }
    }
  };

  return (
    <div
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      className={cn(
        "group/msg relative flex items-end gap-2.5",
        isMe ? "flex-row-reverse" : "flex-row",
        isFirstInGroup ? "mt-3 first:mt-0" : "mt-0.5"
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
            "flex items-center gap-1.5 max-w-full",
            isMe ? "flex-row-reverse" : "flex-row"
          )}
        >
          {/* Message bubble or large-emoji display */}
          {emojiOnly ? (
            <div
              className="px-1 py-0.5 text-3xl leading-snug select-text"
              title={fullTimestamp}
              suppressHydrationWarning
            >
              {message.content.trim()}
            </div>
          ) : (
            <div
              className={cn(
                "rounded-bubble px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] min-w-0",
                getBubbleCornerClasses(isMe, isFirstInGroup, isLastInGroup),
                isMe
                  ? "bg-accent text-on-accent"
                  : "bg-surface-raised border border-border text-text"
              )}
            >
              {renderSegments(segments, isMe)}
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

          {/* Hover / focus / touch action toolbar + per-message timestamp */}
          <div
            className={cn(
              "flex items-center gap-1 shrink-0 transition-opacity duration-fast",
              touchActive
                ? "opacity-100"
                : "opacity-0 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100"
            )}
          >
            <div
              role="toolbar"
              aria-label="Message actions"
              className="inline-flex items-center rounded-control border border-border bg-surface p-0.5 shadow-sm"
            >
              {actions.map((action) => (
                <IconButton
                  key={action.id}
                  variant="ghost"
                  aria-label={action.label}
                  title={action.label}
                  onClick={action.onSelect}
                  className="h-6 w-6 p-0"
                >
                  {action.icon}
                </IconButton>
              ))}
            </div>

            {timeLabel && (isMe || !isFirstInGroup) && (
              <time
                dateTime={message.timestamp}
                title={fullTimestamp}
                suppressHydrationWarning
                className="text-2xs font-mono text-text-muted px-0.5 shrink-0"
              >
                {timeLabel}
              </time>
            )}
          </div>
        </div>
      </div>

      <span className="sr-only" aria-live="polite">
        {copied ? "Message copied" : ""}
      </span>
    </div>
  );
}

const MessageItem = memo(MessageItemComponent);
export default MessageItem;
