"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button, Checkbox, IconButton, Input } from "@/components/ui";
import type { RoomSummary } from "@/types/chat";
import {
  MAX_ROOM_DESCRIPTION_LENGTH,
  MAX_ROOM_NAME_LENGTH,
} from "@/types/constants";

interface EditRoomFormProps {
  room: RoomSummary;
  onEditRoom: (
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ) => Promise<string | null>;
  onCancel: () => void;
}

export default function EditRoomForm({
  room,
  onEditRoom,
  onCancel,
}: EditRoomFormProps) {
  const [name, setName] = useState(room.name);
  const [description, setDescription] = useState(room.description);
  const [isPrivate, setIsPrivate] = useState(room.isPrivate);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const err = await onEditRoom(room.id, { name, description, isPrivate });
    if (err) {
      setError(err);
    } else {
      onCancel();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-4 mt-3 rounded-xl border border-border bg-surface/90 p-3 space-y-2"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-text">
          Edit{" "}
          <span className="font-mono">
            {room.isPrivate ? room.id : `#${room.id}`}
          </span>
        </span>
        <IconButton
          onClick={onCancel}
          aria-label="Close edit room"
          className="p-0.5"
        >
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Input
          type="text"
          maxLength={MAX_ROOM_NAME_LENGTH}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Room name"
          className="bg-canvas"
        />
        <Input
          type="text"
          maxLength={MAX_ROOM_DESCRIPTION_LENGTH}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          className="bg-canvas"
        />
      </div>
      <Checkbox
        label="Private room (members only)"
        checked={isPrivate}
        onChange={(e) => setIsPrivate(e.target.checked)}
      />
      {error && (
        <p role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm">
          Save changes
        </Button>
      </div>
    </form>
  );
}
