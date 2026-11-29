"use client";

import { memo } from "react";
import { Hash, Lock } from "lucide-react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { RoomSummary } from "@/types/chat";

interface RoomListItemProps {
  room: RoomSummary;
  isActive: boolean;
  onSelectRoom: (roomId: string) => void;
}

function RoomListItemComponent({
  room,
  isActive,
  onSelectRoom,
}: RoomListItemProps) {
  return (
    <button
      type="button"
      aria-current={isActive ? "page" : undefined}
      onClick={() => onSelectRoom(room.id)}
      className={cn(
        "w-full flex items-center justify-between rounded-control px-2.5 py-2 text-sm transition duration-fast cursor-pointer",
        isActive
          ? "bg-accent-soft text-text font-medium"
          : "text-text-secondary hover:bg-surface-raised/70 hover:text-text"
      )}
    >
      <span className="flex items-center gap-2 truncate">
        {room.isPrivate ? (
          <Lock
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isActive ? "text-accent-text" : "text-text-muted"
            )}
          />
        ) : (
          <Hash
            className={cn(
              "h-4 w-4 shrink-0",
              isActive ? "text-accent-text" : "text-text-muted"
            )}
          />
        )}
        <span className="truncate font-mono">{room.name}</span>
      </span>
      {room.userCount > 0 && (
        <Badge variant="count" tone={isActive ? "accent" : "neutral"}>
          {room.userCount}
        </Badge>
      )}
    </button>
  );
}

const RoomListItem = memo(RoomListItemComponent);
export default RoomListItem;
