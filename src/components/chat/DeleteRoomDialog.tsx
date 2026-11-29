"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import type { RoomSummary } from "@/types/chat";

interface DeleteRoomDialogProps {
  room: RoomSummary;
  onDeleteRoom: (roomId: string) => Promise<string | null>;
  onClose: () => void;
}

export default function DeleteRoomDialog({
  room,
  onDeleteRoom,
  onClose,
}: DeleteRoomDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setError(null);
    setDeleting(true);
    const err = await onDeleteRoom(room.id);
    setDeleting(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-room-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay backdrop-blur-xs p-4"
      onClick={() => {
        if (!deleting) onClose();
      }}
    >
      <div
        className="w-full max-w-sm rounded-card border border-border bg-surface p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3
            id="delete-room-title"
            className="text-sm font-semibold text-text"
          >
            Delete{" "}
            {room.isPrivate ? (
              "private room"
            ) : (
              <span className="font-mono">#{room.name}</span>
            )}
            ?
          </h3>
          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
            This will permanently remove{" "}
            <span className="text-text font-medium font-mono">{room.name}</span>{" "}
            and its messages for all members.
          </p>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-text"
          >
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={deleting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={deleting}
            onClick={handleConfirm}
          >
            {deleting ? "Deleting…" : "Delete room"}
          </Button>
        </div>
      </div>
    </div>
  );
}
