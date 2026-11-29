"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { RoomSummary } from "@/types/chat";
import RoomListItem from "./RoomListItem";

const FILTER_THRESHOLD = 8;

interface RoomListProps {
  rooms: RoomSummary[];
  currentRoomId: string;
  onSelectRoom: (roomId: string) => void;
}

export default function RoomList({
  rooms,
  currentRoomId,
  onSelectRoom,
}: RoomListProps) {
  const [query, setQuery] = useState("");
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
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter rooms"
            placeholder="Filter rooms…"
            className="w-full rounded-control border border-border bg-canvas/80 pl-8 pr-7 py-1.5 text-xs text-text placeholder:text-text-muted focus:border-accent-hover/70 focus:outline-none transition duration-fast"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear room filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <nav aria-label="Room list" className="space-y-0.5">
        {filteredRooms.length > 0 ? (
          filteredRooms.map((room) => (
            <RoomListItem
              key={room.id}
              room={room}
              isActive={room.id === currentRoomId}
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
