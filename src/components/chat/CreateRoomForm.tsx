"use client";

import { useState } from "react";
import { Button, Checkbox, Input } from "@/components/ui";
import {
  MAX_ROOM_DESCRIPTION_LENGTH,
  MAX_ROOM_NAME_LENGTH,
} from "@/types/constants";

interface CreateRoomFormProps {
  onCreateRoom: (
    name: string,
    description: string,
    isPrivate: boolean
  ) => Promise<string | null>;
  onCancel: () => void;
}

export default function CreateRoomForm({
  onCreateRoom,
  onCancel,
}: CreateRoomFormProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const err = await onCreateRoom(name, description, isPrivate);
    if (err) {
      setError(err);
    } else {
      setName("");
      setDescription("");
      setIsPrivate(false);
      onCancel();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-3 rounded-xl border border-border bg-canvas/90 p-2.5 space-y-2"
    >
      <Input
        type="text"
        maxLength={MAX_ROOM_NAME_LENGTH}
        autoFocus
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="room-name"
      />
      <Input
        type="text"
        maxLength={MAX_ROOM_DESCRIPTION_LENGTH}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Short description (optional)"
      />
      <Checkbox
        label="Private room (members only)"
        checked={isPrivate}
        onChange={(e) => setIsPrivate(e.target.checked)}
        containerClassName="px-0.5"
      />
      {error && (
        <p role="alert" className="text-2xs text-danger-text">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm">
          Create
        </Button>
      </div>
    </form>
  );
}
