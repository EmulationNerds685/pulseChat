"use client";

import type { RoomSummary } from "@/types/chat";
import RoomListItem from "./RoomListItem";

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
  return (
    <nav className="space-y-0.5">
      {rooms.map((room) => (
        <RoomListItem
          key={room.id}
          room={room}
          isActive={room.id === currentRoomId}
          onSelectRoom={onSelectRoom}
        />
      ))}
    </nav>
  );
}
