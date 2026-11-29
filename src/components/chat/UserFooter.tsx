"use client";

import { LogOut, Settings, Wifi, WifiOff } from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";

interface UserFooterProps {
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  connected: boolean;
  canEditProfile: boolean;
  onToggleProfile: () => void;
  onLeave: () => void;
}

export default function UserFooter({
  username,
  avatarColor,
  avatarImage,
  connected,
  canEditProfile,
  onToggleProfile,
  onLeave,
}: UserFooterProps) {
  return (
    <div className="p-3 border-t border-border bg-surface/90 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <Avatar
          name={username}
          color={avatarColor}
          image={avatarImage}
          size="md"
          status={connected ? "online" : "reconnecting"}
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-text truncate">{username}</p>
          <p className="text-2xs text-text-muted flex items-center gap-1">
            {connected ? (
              <>
                <Wifi className="h-2.5 w-2.5 text-success" /> Connected
              </>
            ) : (
              <>
                <WifiOff className="h-2.5 w-2.5 text-warning" /> Reconnecting…
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1">
        {canEditProfile && (
          <IconButton
            onClick={onToggleProfile}
            title="Edit profile"
            aria-label="Edit profile"
          >
            <Settings className="h-4 w-4" />
          </IconButton>
        )}
        <IconButton
          onClick={onLeave}
          title="Sign out"
          aria-label="Sign out"
          className="hover:text-danger-text"
        >
          <LogOut className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  );
}
