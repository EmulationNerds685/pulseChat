"use client";

import { CheckCheck, MessageSquare, Plus, X } from "lucide-react";
import { Drawer, IconButton } from "@/components/ui";
import type {
  AvatarMode,
  DmSummary,
  RoomSummary,
  RoomUnreadCount,
} from "@/types/chat";
import DmList from "./DmList";
import RoomList from "./RoomList";
import UserFooter from "./UserFooter";

interface ChannelSidebarProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSummary[];
  dms?: DmSummary[];
  currentRoomId: string;
  unreadByRoom?: Record<string, RoomUnreadCount>;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateRoom: () => void;
  onOpenNewDm?: () => void;
  onMarkAllRead?: () => void;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  connected: boolean;
  canEditProfile: boolean;
  onOpenProfile: () => void;
  onLeave: () => void;
}

function SidebarContent({
  rooms,
  dms = [],
  currentRoomId,
  unreadByRoom,
  onSelectRoom,
  onOpenCreateRoom,
  onOpenNewDm,
  onMarkAllRead,
  username,
  avatarColor,
  avatarImage,
  avatarMode,
  connected,
  canEditProfile,
  onOpenProfile,
  onLeave,
  onClose,
  showCloseButton,
}: Omit<ChannelSidebarProps, "open"> & { showCloseButton: boolean }) {
  const hasAnyUnread = Boolean(
    unreadByRoom &&
      Object.values(unreadByRoom).some((entry) => entry.unread > 0)
  );
  return (
    <>
      <div className="h-14 px-4 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-control bg-accent-soft border border-accent-hover/30 flex items-center justify-center text-accent-text shrink-0">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-semibold tracking-tight text-text truncate">
            PulseChat
          </span>
        </div>
        {showCloseButton && (
          <IconButton
            onClick={onClose}
            className="p-1"
            aria-label="Close rooms menu"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-2xs font-semibold uppercase tracking-wider text-text-muted">
              Channels
            </span>
            <div className="flex items-center gap-0.5">
              {onMarkAllRead && hasAnyUnread && (
                <IconButton
                  onClick={onMarkAllRead}
                  className="p-1"
                  title="Mark all as read"
                  aria-label="Mark all as read"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </IconButton>
              )}
              <IconButton
                onClick={onOpenCreateRoom}
                className="p-1"
                title="Create room"
                aria-label="Create room"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </IconButton>
            </div>
          </div>

          <RoomList
            rooms={rooms}
            currentRoomId={currentRoomId}
            unreadByRoom={unreadByRoom}
            onSelectRoom={onSelectRoom}
          />
        </div>

        <div className="pt-2 border-t border-border/70">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-2xs font-semibold uppercase tracking-wider text-text-muted">
              Direct messages
            </span>
            {onOpenNewDm && (
              <IconButton
                onClick={onOpenNewDm}
                className="p-1"
                title="New direct message"
                aria-label="New direct message"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </IconButton>
            )}
          </div>

          <DmList
            dms={dms}
            currentRoomId={currentRoomId}
            unreadByRoom={unreadByRoom}
            onSelectDm={onSelectRoom}
          />
        </div>
      </div>

      <UserFooter
        username={username}
        avatarColor={avatarColor}
        avatarImage={avatarImage}
        avatarMode={avatarMode}
        connected={connected}
        canEditProfile={canEditProfile}
        onOpenProfile={onOpenProfile}
        onLeave={onLeave}
      />
    </>
  );
}

export default function ChannelSidebar({
  open,
  onClose,
  ...rest
}: ChannelSidebarProps) {
  return (
    <>
      {/* Static desktop sidebar (lg+) */}
      <aside
        aria-label="Channels"
        className="hidden lg:flex w-64 shrink-0 bg-surface border-r border-border flex-col"
      >
        <SidebarContent {...rest} onClose={onClose} showCloseButton={false} />
      </aside>

      {/* Mobile / tablet drawer (< lg) */}
      <Drawer
        open={open}
        onClose={onClose}
        side="left"
        label="Channels"
        backdropClassName="lg:hidden"
      >
        <SidebarContent {...rest} onClose={onClose} showCloseButton={true} />
      </Drawer>
    </>
  );
}
