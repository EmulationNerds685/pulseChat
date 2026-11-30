"use client";

import { Users, X } from "lucide-react";
import { Avatar, Drawer, IconButton } from "@/components/ui";
import type { OnlineUser } from "@/types/chat";
import { OnlineUsersSkeleton } from "./WorkspaceSkeleton";

interface OnlineUsersSidebarProps {
  open: boolean;
  onClose: () => void;
  onlineUsers: OnlineUser[];
  socketId: string | undefined;
  loadingUsers?: boolean;
}

function OnlineUsersContent({
  onlineUsers,
  socketId,
  loadingUsers = false,
  onClose,
  showCloseButton,
}: Omit<OnlineUsersSidebarProps, "open"> & { showCloseButton: boolean }) {
  return (
    <>
      <div className="h-14 px-4 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-sm font-semibold text-text">
          <Users className="h-4 w-4 text-success" aria-hidden="true" />
          <span>Online — {onlineUsers.length}</span>
        </div>
        {showCloseButton && (
          <IconButton
            onClick={onClose}
            className="p-1"
            aria-label="Close online users"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        )}
      </div>

      {loadingUsers && onlineUsers.length === 0 ? (
        <OnlineUsersSkeleton />
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {onlineUsers.map((u) => {
            const isSelf = u.id === socketId;
            return (
              <div
                key={u.id}
                className="flex items-center gap-2.5 rounded-control px-2 py-1.5 hover:bg-surface-raised/60 transition duration-fast"
              >
                <Avatar
                  name={u.username}
                  color={u.avatarColor}
                  image={u.avatarImage}
                  avatarMode={u.avatarMode}
                  size="sm"
                  status="online"
                  decorative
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
      )}
    </>
  );
}

export default function OnlineUsersSidebar({
  open,
  onClose,
  onlineUsers,
  socketId,
  loadingUsers = false,
}: OnlineUsersSidebarProps) {
  return (
    <>
      {/* Static wide desktop sidebar (xl+) */}
      <aside
        aria-label="Online users"
        className="hidden xl:flex w-60 shrink-0 bg-surface border-l border-border flex-col"
      >
        <OnlineUsersContent
          onlineUsers={onlineUsers}
          socketId={socketId}
          loadingUsers={loadingUsers}
          onClose={onClose}
          showCloseButton={false}
        />
      </aside>

      {/* Mobile / tablet / laptop drawer (< xl) */}
      <Drawer
        open={open}
        onClose={onClose}
        side="right"
        label="Online users"
        backdropClassName="xl:hidden"
      >
        <OnlineUsersContent
          onlineUsers={onlineUsers}
          socketId={socketId}
          loadingUsers={loadingUsers}
          onClose={onClose}
          showCloseButton={true}
        />
      </Drawer>
    </>
  );
}
