"use client";

import { useEffect, useRef, useState } from "react";
import {
  EyeOff,
  Hash,
  Lock,
  Menu,
  MoreVertical,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";
import type { DmSummary, RoomSummary } from "@/types/chat";

interface RoomHeaderProps {
  activeRoom: RoomSummary | undefined;
  activeDm?: DmSummary | null;
  currentRoomId: string;
  isRoomOwner: boolean;
  canEditRoom: boolean;
  canDeleteRoom: boolean;
  onlineCount: number;
  connected?: boolean;
  loadingUsers?: boolean;
  onOpenRoomsDrawer: () => void;
  onOpenEditRoom: () => void;
  onOpenDeleteRoom: () => void;
  onHideDm?: () => void;
  onToggleUsersDrawer: () => void;
}

export default function RoomHeader({
  activeRoom,
  activeDm = null,
  currentRoomId,
  isRoomOwner,
  canEditRoom,
  canDeleteRoom,
  onlineCount,
  connected = true,
  loadingUsers = false,
  onOpenRoomsDrawer,
  onOpenEditRoom,
  onOpenDeleteRoom,
  onHideDm,
  onToggleUsersDrawer,
}: RoomHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const isDirect = Boolean(activeDm);
  const showEdit = !isDirect && isRoomOwner && canEditRoom;
  const showDelete = !isDirect && isRoomOwner && canDeleteRoom;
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

        {activeDm ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              name={activeDm.peer.name}
              color={activeDm.peer.avatarColor}
              image={activeDm.peer.image}
              avatarMode={activeDm.peer.avatarMode}
              size="sm"
              status={activeDm.peer.online ? "online" : "offline"}
              decorative
            />
            <div className="min-w-0">
              <h1 className="font-semibold text-sm sm:text-base text-text truncate">
                {activeDm.peer.name}
              </h1>
              <p className="text-2xs text-text-muted truncate">
                {activeDm.peer.online ? "Online" : "Offline"}
              </p>
            </div>
          </div>
        ) : (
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
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {activeDm && onHideDm && (
          <div ref={menuContainerRef} className="relative">
            <IconButton
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Conversation actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="min-h-10 min-w-10"
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </IconButton>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Conversation actions"
                className="absolute right-0 mt-1.5 w-44 rounded-control border border-border bg-surface p-1 shadow-xl z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onHideDm();
                  }}
                  className="w-full flex items-center gap-2 rounded-control px-2.5 py-2 text-xs text-text-secondary hover:bg-surface-raised hover:text-text transition duration-fast cursor-pointer"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hide conversation</span>
                </button>
              </div>
            )}
          </div>
        )}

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

        {!isDirect && (
          <button
            type="button"
            onClick={onToggleUsersDrawer}
            aria-label={
              !connected
                ? "Show online users, reconnecting"
                : loadingUsers
                  ? "Show online users, loading"
                  : `Show online users, ${onlineCount} online`
            }
            className="min-h-10 flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text transition duration-fast cursor-pointer xl:hidden"
          >
            <Users
              className={
                !connected || loadingUsers
                  ? "h-3.5 w-3.5 text-text-muted"
                  : "h-3.5 w-3.5 text-success"
              }
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">
              {!connected || loadingUsers ? "–" : onlineCount}
            </span>
          </button>
        )}
      </div>
    </header>
  );
}
