"use client";

import { useRef, useState } from "react";
import { Avatar, Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { DmSummary, RoomUnreadCount } from "@/types/chat";

export interface DmListProps {
  dms: DmSummary[];
  currentRoomId: string;
  unreadByRoom?: Record<string, RoomUnreadCount>;
  onSelectDm: (roomId: string) => void;
}

export default function DmList({
  dms,
  currentRoomId,
  unreadByRoom,
  onSelectDm,
}: DmListProps) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (dms.length === 0) {
    return (
      <p className="px-2 py-2 text-xs text-text-muted">
        No direct messages yet.
      </p>
    );
  }

  const activeIdx = dms.findIndex((d) => d.id === currentRoomId);
  const tabbableIdx =
    activeIdx !== -1
      ? activeIdx
      : Math.min(focusedIndex, Math.max(0, dms.length - 1));

  const focusItem = (idx: number) => {
    setFocusedIndex(idx);
    itemRefs.current[idx]?.focus();
  };

  return (
    <nav aria-label="Direct messages" className="space-y-0.5">
      {dms.map((dm, idx) => {
        const isActive = dm.id === currentRoomId;
        const unread = unreadByRoom?.[dm.id]?.unread ?? 0;
        const unreadLabel = unread > 99 ? "99+" : String(unread);

        return (
          <button
            key={dm.id}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            tabIndex={idx === tabbableIdx ? 0 : -1}
            aria-current={isActive ? "page" : undefined}
            onClick={() => onSelectDm(dm.id)}
            onFocus={() => setFocusedIndex(idx)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                focusItem((idx + 1) % dms.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                focusItem((idx - 1 + dms.length) % dms.length);
              } else if (e.key === "Home") {
                e.preventDefault();
                focusItem(0);
              } else if (e.key === "End") {
                e.preventDefault();
                focusItem(dms.length - 1);
              }
            }}
            className={cn(
              "w-full min-h-9 flex items-center justify-between gap-2 rounded-control px-2 py-1.5 text-left text-sm transition duration-fast cursor-pointer",
              isActive
                ? "bg-accent-soft text-text font-medium"
                : unread > 0
                  ? "text-text font-semibold hover:bg-surface-raised/60"
                  : "text-text-secondary hover:bg-surface-raised/60 hover:text-text"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Avatar
                name={dm.peer.name}
                color={dm.peer.avatarColor}
                image={dm.peer.image}
                avatarMode={dm.peer.avatarMode}
                size="sm"
                status={dm.peer.online ? "online" : "offline"}
                decorative
              />
              <span className="truncate">{dm.peer.name}</span>
              <span className="sr-only">
                {dm.peer.online ? ", online" : ", offline"}
                {unread > 0
                  ? `, ${unread} unread ${unread === 1 ? "message" : "messages"}`
                  : ""}
              </span>
            </div>

            {unread > 0 && (
              <Badge
                variant="count"
                tone="accent"
                className="shrink-0"
                aria-hidden="true"
              >
                {unreadLabel}
              </Badge>
            )}
          </button>
        );
      })}
    </nav>
  );
}
