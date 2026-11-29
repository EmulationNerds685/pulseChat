"use client";

import { Users, X } from "lucide-react";
import { Avatar, IconButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { OnlineUser } from "@/types/chat";

interface OnlineUsersSidebarProps {
  open: boolean;
  onClose: () => void;
  onlineUsers: OnlineUser[];
  socketId: string | undefined;
}

export default function OnlineUsersSidebar({
  open,
  onClose,
  onlineUsers,
  socketId,
}: OnlineUsersSidebarProps) {
  return (
    <aside
      aria-label="Online users"
      className={cn(
        "fixed inset-y-0 right-0 z-40 w-60 bg-surface border-l border-border flex flex-col transition-transform duration-base xl:static xl:translate-x-0",
        open ? "translate-x-0" : "translate-x-full"
      )}
    >
      <div className="h-14 px-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-text">
          <Users className="h-4 w-4 text-success" />
          <span>Online — {onlineUsers.length}</span>
        </div>
        <IconButton
          onClick={onClose}
          className="xl:hidden p-1"
          aria-label="Close online users"
        >
          <X className="h-5 w-5" />
        </IconButton>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {onlineUsers.map((u) => {
          const isSelf = u.id === socketId;
          return (
            <div
              key={u.id}
              className="flex items-center gap-2.5 rounded-control px-2 py-1.5 hover:bg-surface-raised/50 transition duration-fast"
            >
              <Avatar
                name={u.username}
                color={u.avatarColor}
                image={u.avatarImage}
                size="sm"
                status="online"
              />
              <span className="text-sm text-text truncate">
                {u.username}
                {isSelf && (
                  <span className="ml-1.5 text-2xs font-mono text-text-muted">
                    (you)
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
