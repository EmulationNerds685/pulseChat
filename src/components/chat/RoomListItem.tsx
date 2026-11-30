"use client";

import { memo, type KeyboardEvent } from "react";
import { Hash, Lock } from "lucide-react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { RoomSummary } from "@/types/chat";

interface RoomListItemProps {
  room: RoomSummary;
  isActive: boolean;
  tabIndex: number;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onSelectRoom: (roomId: string) => void;
}

function RoomListItemComponent({
  room,
  isActive,
  tabIndex,
  buttonRef,
  onKeyDown,
  onSelectRoom,
}: RoomListItemProps) {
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
          : "text-text-secondary hover:bg-surface-raised/70 hover:text-text"
      )}
    >
      <span className="flex items-center gap-2 min-w-0">
        {room.isPrivate ? (
          <Lock
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isActive ? "text-accent-text" : "text-text-muted"
            )}
            aria-hidden="true"
          />
        ) : (
          <Hash
            className={cn(
              "h-4 w-4 shrink-0",
              isActive ? "text-accent-text" : "text-text-muted"
            )}
            aria-hidden="true"
          />
        )}
        <span className="truncate font-mono">{room.name}</span>
      </span>
      {room.userCount > 0 && (
        <Badge
          variant="count"
          tone="neutral"
          className="shrink-0 font-mono text-2xs tabular-nums"
        >
          {room.userCount}
          <span className="sr-only"> online</span>
        </Badge>
      )}
    </button>
  );
}

const RoomListItem = memo(RoomListItemComponent);
export default RoomListItem;
