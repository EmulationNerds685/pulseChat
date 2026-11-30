"use client";

import { memo, type KeyboardEvent } from "react";
import { Hash, Lock } from "lucide-react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatUnreadBadgeCount } from "@/lib/seenBy";
import type { RoomSummary } from "@/types/chat";

interface RoomListItemProps {
  room: RoomSummary;
  isActive: boolean;
  unreadCount?: number;
  mentionCount?: number;
  tabIndex: number;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onSelectRoom: (roomId: string) => void;
}

function RoomListItemComponent({
  room,
  isActive,
  unreadCount = 0,
  mentionCount = 0,
  tabIndex,
  buttonRef,
  onKeyDown,
  onSelectRoom,
}: RoomListItemProps) {
  const hasUnread = !isActive && unreadCount > 0;
  const hasMentions = !isActive && mentionCount > 0;

  const unreadSrText = hasUnread
    ? hasMentions
      ? `, ${unreadCount} unread, ${mentionCount} ${mentionCount === 1 ? "mention" : "mentions"}`
      : `, ${unreadCount} unread`
    : "";

  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={tabIndex}
      aria-current={isActive ? "page" : undefined}
      onKeyDown={onKeyDown}
      onClick={() => onSelectRoom(room.id)}
      className={cn(
        "w-full min-h-10 flex items-center justify-between gap-2 rounded-control px-2.5 py-2 text-sm transition duration-fast cursor-pointer",
        isActive
          ? "bg-accent-soft text-text font-medium"
          : hasUnread
            ? "text-text font-semibold hover:bg-surface-raised/70"
            : "text-text-secondary hover:bg-surface-raised/70 hover:text-text"
      )}
    >
      <span className="flex items-center gap-2 min-w-0">
        {room.isPrivate ? (
          <Lock
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isActive || hasUnread ? "text-accent-text" : "text-text-muted"
            )}
            aria-hidden="true"
          />
        ) : (
          <Hash
            className={cn(
              "h-4 w-4 shrink-0",
              isActive || hasUnread ? "text-accent-text" : "text-text-muted"
            )}
            aria-hidden="true"
          />
        )}
        <span className="truncate font-mono">{room.name}</span>
      </span>

      <span className="flex items-center gap-1.5 shrink-0">
        {hasMentions && (
          <Badge
            variant="count"
            tone="warning"
            className="font-mono text-2xs tabular-nums"
          >
            <span aria-hidden="true">@</span>
          </Badge>
        )}
        {hasUnread && (
          <Badge
            variant="count"
            tone="accent"
            className="font-mono text-2xs tabular-nums"
          >
            <span aria-hidden="true">
              {formatUnreadBadgeCount(unreadCount)}
            </span>
          </Badge>
        )}
        {unreadSrText && <span className="sr-only">{unreadSrText}</span>}
        {room.userCount > 0 && (
          <Badge
            variant="count"
            tone="neutral"
            className="font-mono text-2xs tabular-nums"
          >
            {room.userCount}
            <span className="sr-only"> online</span>
          </Badge>
        )}
      </span>
    </button>
  );
}

const RoomListItem = memo(RoomListItemComponent);
export default RoomListItem;
