"use client";

import { MessageSquare, Plus, X } from "lucide-react";
import { IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { RoomSummary } from "@/types/chat";
import CreateRoomForm from "./CreateRoomForm";
import ProfileSettingsForm from "./ProfileSettingsForm";
import RoomList from "./RoomList";
import UserFooter from "./UserFooter";

interface ChannelSidebarProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomSummary[];
  currentRoomId: string;
  onSelectRoom: (roomId: string) => void;
  creatingRoom: boolean;
  onToggleCreateRoom: () => void;
  onCloseCreateRoom: () => void;
  onCreateRoom: (
    name: string,
    description: string,
    isPrivate: boolean
  ) => Promise<string | null>;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  connected: boolean;
  editingProfile: boolean;
  onToggleProfile: () => void;
  onCloseProfile: () => void;
  onUpdateProfile?: (name: string, avatarColor: string) => Promise<string | null>;
  onLeave: () => void;
}

export default function ChannelSidebar({
  open,
  onClose,
  rooms,
  currentRoomId,
  onSelectRoom,
  creatingRoom,
  onToggleCreateRoom,
  onCloseCreateRoom,
  onCreateRoom,
  username,
  avatarColor,
  avatarImage,
  connected,
  editingProfile,
  onToggleProfile,
  onCloseProfile,
  onUpdateProfile,
  onLeave,
}: ChannelSidebarProps) {
  return (
    <aside
      aria-label="Channels"
      className={cn(
        "fixed inset-y-0 left-0 z-40 w-64 bg-surface border-r border-border flex flex-col transition-transform duration-base lg:static lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full"
      )}
    >
      {/* Brand header */}
      <div className="h-14 px-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-control bg-accent-soft border border-accent-text/30 flex items-center justify-center text-accent-text">
            <MessageSquare className="h-4 w-4" />
          </div>
          <span className="font-semibold tracking-tight text-text">
            PulseChat
          </span>
        </div>
        <IconButton
          onClick={onClose}
          className="lg:hidden p-1"
          aria-label="Close rooms menu"
        >
          <X className="h-5 w-5" />
        </IconButton>
      </div>

      {/* Rooms list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-2xs font-semibold uppercase tracking-wider text-text-muted">
              Channels
            </span>
            <IconButton
              onClick={onToggleCreateRoom}
              className="p-1"
              title="Create room"
              aria-label="Create room"
            >
              <Plus className="h-3.5 w-3.5" />
            </IconButton>
          </div>

          {creatingRoom && (
            <CreateRoomForm
              onCreateRoom={onCreateRoom}
              onCancel={onCloseCreateRoom}
            />
          )}

          <RoomList
            rooms={rooms}
            currentRoomId={currentRoomId}
            onSelectRoom={onSelectRoom}
          />
        </div>
      </div>

      {/* Current User Footer */}
      <UserFooter
        username={username}
        avatarColor={avatarColor}
        avatarImage={avatarImage}
        connected={connected}
        canEditProfile={Boolean(onUpdateProfile)}
        onToggleProfile={onToggleProfile}
        onLeave={onLeave}
      />

      {editingProfile && onUpdateProfile && (
        <ProfileSettingsForm
          initialName={username}
          initialColor={avatarColor}
          onUpdateProfile={onUpdateProfile}
          onCancel={onCloseProfile}
        />
      )}
    </aside>
  );
}
