"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import type { RoomSummary } from "@/types/chat";

export interface DeleteRoomDialogProps {
  open: boolean;
  room: RoomSummary | null;
  onDeleteRoom: (roomId: string) => Promise<string | null>;
  onClose: () => void;
}

export default function DeleteRoomDialog({
  open,
  room,
  onDeleteRoom,
  onClose,
}: DeleteRoomDialogProps) {
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setConfirmName("");
      setDeleting(false);
      setError(null);
    }
  }, [open, room?.id]);

  if (!room) return null;

  const isConfirmed = confirmName.trim() === room.name;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;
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
    <Modal
      open={open}
      onClose={() => {
        if (!deleting) onClose();
      }}
      title="Delete room"
      className="max-w-md"
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-danger/25 bg-danger-soft text-danger-text">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-text">
              Delete{" "}
              <span className="font-mono text-danger-text">
                {room.isPrivate ? room.name : `#${room.name}`}
              </span>
              ?
            </p>
            <p className="text-xs text-text-secondary leading-relaxed">
              This will permanently delete the room and all of its messages for
              every member. This action cannot be undone.
            </p>
          </div>
        </div>

        <Input
          label={`Type ${room.name} to confirm`}
          value={confirmName}
          onChange={(e) => setConfirmName(e.target.value)}
          placeholder={room.name}
          autoComplete="off"
          className="font-mono"
        />

        {error && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-text"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button
            variant="ghost"
            size="sm"
            disabled={deleting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="danger"
            size="sm"
            disabled={!isConfirmed}
            loading={deleting}
          >
            {deleting ? "Deleting…" : "Delete room"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
