"use client";

import { LogOut, Settings, Wifi, WifiOff } from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";
import type { AvatarMode } from "@/types/chat";

interface UserFooterProps {
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  connected: boolean;
  canEditProfile: boolean;
  onOpenProfile: () => void;
  onLeave: () => void;
}

export default function UserFooter({
  username,
  avatarColor,
  avatarImage,
  avatarMode,
  connected,
  canEditProfile,
  onOpenProfile,
  onLeave,
}: UserFooterProps) {
  return (
    <div className="p-3 border-t border-border bg-surface/90 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <Avatar
          name={username}
          color={avatarColor}
          image={avatarImage}
          avatarMode={avatarMode}
          size="md"
          status={connected ? "online" : "reconnecting"}
          decorative
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-text truncate">{username}</p>
          <p className="text-2xs text-text-muted flex items-center gap-1">
            {connected ? (
              <>
                <Wifi className="h-2.5 w-2.5 text-success" aria-hidden="true" />{" "}
                Connected
              </>
            ) : (
              <>
                <WifiOff
                  className="h-2.5 w-2.5 text-warning"
                  aria-hidden="true"
                />{" "}
                Reconnecting…
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {canEditProfile && (
          <IconButton
            onClick={onOpenProfile}
            title="Profile settings"
            aria-label="Edit profile"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        )}
        <IconButton
          onClick={onLeave}
          title="Sign out"
          aria-label="Sign out"
          className="hover:text-danger-text"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}
