"use client";

import { useEffect, useRef, useState } from "react";
import {
  Hash,
  Lock,
  Menu,
  MoreVertical,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const showEdit = isRoomOwner && canEditRoom;
  const showDelete = isRoomOwner && canDeleteRoom;
  const hasOwnerActions = showEdit || showDelete;

  useEffect(() => {
    setMenuOpen(false);
  }, [currentRoomId]);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="h-14 px-3 sm:px-4 border-b border-border bg-canvas/85 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-3 shrink-0">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <IconButton
          onClick={onOpenRoomsDrawer}
          className="lg:hidden shrink-0 min-h-10 min-w-10"
          aria-label="Open channels"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </IconButton>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {activeRoom?.isPrivate ? (
              <Lock
                className="h-4 w-4 text-accent-text shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Hash
                className="h-4 w-4 text-accent-text shrink-0"
                aria-hidden="true"
              />
            )}
            <h1 className="font-semibold font-mono text-sm sm:text-base text-text truncate">
              {activeRoom?.name || currentRoomId}
            </h1>
          </div>
          {activeRoom?.description && (
            <p className="text-xs text-text-muted truncate">
              {activeRoom.description}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Inline owner actions on >= 640px */}
        {hasOwnerActions && (
          <div className="hidden sm:flex items-center gap-1">
            {showEdit && (
              <IconButton
                onClick={onOpenEditRoom}
                title="Edit room"
                aria-label="Edit room"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            )}
            {showDelete && (
              <IconButton
                onClick={onOpenDeleteRoom}
                title="Delete room"
                aria-label="Delete room"
                className="hover:text-danger-text"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            )}
          </div>
        )}

        {/* Overflow menu for owner actions below 640px so 375px fits cleanly */}
        {hasOwnerActions && (
          <div ref={menuContainerRef} className="relative sm:hidden">
            <IconButton
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Room actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="min-h-10 min-w-10"
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </IconButton>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Room actions"
                className="absolute right-0 mt-1.5 w-40 rounded-control border border-border bg-surface p-1 shadow-xl z-30"
              >
                {showEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenEditRoom();
                    }}
                    className="w-full flex items-center gap-2 rounded-control px-2.5 py-2 text-xs text-text-secondary hover:bg-surface-raised hover:text-text transition duration-fast cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit room</span>
                  </button>
                )}
                {showDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDeleteRoom();
                    }}
                    className="w-full flex items-center gap-2 rounded-control px-2.5 py-2 text-xs text-danger-text hover:bg-danger-soft transition duration-fast cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete room</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleUsersDrawer}
          aria-label={`Show online users, ${onlineCount} online`}
          className="min-h-10 flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text transition duration-fast cursor-pointer xl:hidden"
        >
          <Users className="h-3.5 w-3.5 text-success" aria-hidden="true" />
          <span className="font-mono tabular-nums">{onlineCount}</span>
        </button>
      </div>
    </header>
  );
}
