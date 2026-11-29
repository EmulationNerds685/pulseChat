"use client";

import { Hash, Lock, Menu, Pencil, Trash2, Users } from "lucide-react";
import { IconButton } from "@/components/ui";
import type { RoomSummary } from "@/types/chat";

interface RoomHeaderProps {
  activeRoom: RoomSummary | undefined;
  currentRoomId: string;
  isRoomOwner: boolean;
  canEditRoom: boolean;
  canDeleteRoom: boolean;
  onlineCount: number;
  onOpenRoomsDrawer: () => void;
  onOpenEditRoom: () => void;
  onOpenDeleteRoom: () => void;
  onToggleUsersDrawer: () => void;
}

export default function RoomHeader({
  activeRoom,
  currentRoomId,
  isRoomOwner,
  canEditRoom,
  canDeleteRoom,
  onlineCount,
  onOpenRoomsDrawer,
  onOpenEditRoom,
  onOpenDeleteRoom,
  onToggleUsersDrawer,
}: RoomHeaderProps) {
  return (
    <header className="h-14 px-4 border-b border-border bg-canvas/80 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <IconButton
          onClick={onOpenRoomsDrawer}
          className="lg:hidden"
          aria-label="Open channels"
        >
          <Menu className="h-5 w-5" />
        </IconButton>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {activeRoom?.isPrivate ? (
              <Lock className="h-4 w-4 text-accent-text shrink-0" />
            ) : (
              <Hash className="h-4 w-4 text-accent-text shrink-0" />
            )}
            <h2 className="font-semibold font-mono text-text truncate">
              {activeRoom?.name || currentRoomId}
            </h2>
          </div>
          {activeRoom?.description && (
            <p className="text-xs text-text-muted truncate">
              {activeRoom.description}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {isRoomOwner && canEditRoom && (
          <IconButton
            onClick={onOpenEditRoom}
            title="Edit room"
            aria-label="Edit room"
          >
            <Pencil className="h-4 w-4" />
          </IconButton>
        )}
        {isRoomOwner && canDeleteRoom && (
          <IconButton
            onClick={onOpenDeleteRoom}
            title="Delete room"
            aria-label="Delete room"
            className="hover:text-danger-text"
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        )}
        <button
          type="button"
          onClick={onToggleUsersDrawer}
          aria-label="Toggle online users"
          className="flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text transition duration-fast cursor-pointer xl:hidden"
        >
          <Users className="h-3.5 w-3.5 text-success" />
          <span>{onlineCount}</span>
        </button>
      </div>
    </header>
  );
}
