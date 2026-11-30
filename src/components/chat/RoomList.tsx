"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import type { RoomSummary, RoomUnreadCount } from "@/types/chat";
import RoomListItem from "./RoomListItem";

const FILTER_THRESHOLD = 8;

interface RoomListProps {
  rooms: RoomSummary[];
  currentRoomId: string;
  unreadByRoom?: Record<string, RoomUnreadCount>;
  onSelectRoom: (roomId: string) => void;
}

export default function RoomList({
  rooms,
  currentRoomId,
  unreadByRoom,
  onSelectRoom,
}: RoomListProps) {
  const [query, setQuery] = useState("");
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const showFilter = rooms.length > FILTER_THRESHOLD;

  const filteredRooms = useMemo(() => {
    if (!showFilter) return rooms;
    const q = query.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [rooms, query, showFilter]);

  const activeIndex = filteredRooms.findIndex((r) => r.id === currentRoomId);
  const rovingIndex =
    focusedIndex !== null && focusedIndex < filteredRooms.length
      ? focusedIndex
      : activeIndex >= 0
        ? activeIndex
        : 0;

  const handleItemKeyDown = (
    index: number,
    e: KeyboardEvent<HTMLButtonElement>
  ) => {
    const count = filteredRooms.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowDown") {
      nextIndex = (index + 1) % count;
    } else if (e.key === "ArrowUp") {
      nextIndex = (index - 1 + count) % count;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      setFocusedIndex(nextIndex);
      itemRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className="space-y-2">
      {showFilter && (
        <div className="relative px-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setFocusedIndex(null);
            }}
            aria-label="Filter rooms"
            placeholder="Filter rooms…"
            className="w-full rounded-control border border-border bg-canvas/80 pl-8 pr-8 py-1.5 text-xs text-text placeholder:text-text-muted focus:border-accent-hover/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover transition duration-fast"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFocusedIndex(null);
              }}
              aria-label="Clear room filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-6 min-w-6 inline-flex items-center justify-center rounded text-text-muted hover:text-text cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <nav aria-label="Channels" className="space-y-0.5">
        {filteredRooms.length > 0 ? (
          filteredRooms.map((room, index) => (
            <RoomListItem
              key={room.id}
              room={room}
              isActive={room.id === currentRoomId}
              unreadCount={unreadByRoom?.[room.id]?.unread ?? 0}
              mentionCount={unreadByRoom?.[room.id]?.mentions ?? 0}
              tabIndex={index === rovingIndex ? 0 : -1}
              buttonRef={(el) => {
                itemRefs.current[index] = el;
              }}
              onKeyDown={(e) => handleItemKeyDown(index, e)}
              onSelectRoom={onSelectRoom}
            />
          ))
        ) : (
          <p className="px-2.5 py-3 text-xs text-text-muted text-center">
            No rooms match &ldquo;{query.trim()}&rdquo;
          </p>
        )}
      </nav>
    </div>
  );
}
