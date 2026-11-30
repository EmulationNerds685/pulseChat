"use client";

import { useEffect, useState } from "react";
import { Hash, Lock } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import { slugifyRoomName } from "@/lib/roomSlug";
import type { RoomSummary } from "@/types/chat";
import {
  MAX_ROOM_DESCRIPTION_LENGTH,
  MAX_ROOM_NAME_LENGTH,
} from "@/types/constants";

export interface EditRoomModalProps {
  open: boolean;
  room: RoomSummary | null;
  onClose: () => void;
  onEditRoom: (
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ) => Promise<string | null>;
}

export default function EditRoomModal({
  open,
  room,
  onClose,
  onEditRoom,
}: EditRoomModalProps) {
  const [name, setName] = useState(room?.name ?? "");
  const [description, setDescription] = useState(room?.description ?? "");
  const [isPrivate, setIsPrivate] = useState(room?.isPrivate ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && room) {
      setName(room.name);
      setDescription(room.description);
      setIsPrivate(room.isPrivate);
      setError(null);
      setSaving(false);
    }
  }, [open, room]);

  if (!room) return null;

  const slugPreview = slugifyRoomName(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Room name cannot be empty.");
      return;
    }
    setError(null);
    setSaving(true);
    const err = await onEditRoom(room.id, {
      name: name.trim(),
      description: description.trim(),
      isPrivate,
    });
    setSaving(false);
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
        if (!saving) onClose();
      }}
      title="Edit room"
      description="Update this room's name, description, or visibility."
      className="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="edit-room-name"
            className="block text-xs font-medium text-text-secondary"
          >
            Room name
          </label>
          <div className="relative flex items-center">
            <Hash
              className="pointer-events-none absolute left-3 h-4 w-4 text-text-muted"
              aria-hidden="true"
            />
            <input
              id="edit-room-name"
              type="text"
              required
              maxLength={MAX_ROOM_NAME_LENGTH}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={
                error ? "edit-room-error edit-room-hint" : "edit-room-hint"
              }
              className="w-full rounded-control border border-border bg-canvas pl-9 pr-3 py-2 text-sm font-mono text-text placeholder:text-text-muted focus:border-accent-hover/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover transition duration-fast"
            />
          </div>
          {slugPreview && (
            <p id="edit-room-hint" className="text-2xs text-text-muted">
              Slug preview:{" "}
              <span className="font-mono text-text-secondary">
                #{slugPreview}
              </span>
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="edit-room-description"
              className="block text-xs font-medium text-text-secondary"
            >
              Description
            </label>
            <span className="font-mono text-2xs text-text-muted tabular-nums">
              {description.length}/{MAX_ROOM_DESCRIPTION_LENGTH}
            </span>
          </div>
          <textarea
            id="edit-room-description"
            rows={2}
            maxLength={MAX_ROOM_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this room about?"
            className="w-full resize-none rounded-control border border-border bg-canvas px-3 py-2 text-sm text-text placeholder:text-text-muted focus:border-accent-hover/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover transition duration-fast"
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface-raised/60 p-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-surface border border-border text-text-secondary">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p
                id="edit-room-private-label"
                className="text-xs font-medium text-text"
              >
                Private room
              </p>
              <p className="text-2xs text-text-muted leading-snug">
                Only invited members can view and join this room.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isPrivate}
            aria-labelledby="edit-room-private-label"
            onClick={() => setIsPrivate((v) => !v)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-fast cursor-pointer",
              isPrivate ? "bg-accent" : "bg-surface border border-border-strong"
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 rounded-full bg-on-accent shadow-sm transition-transform duration-fast",
                isPrivate ? "translate-x-6" : "translate-x-1"
              )}
            />
          </button>
        </div>

        {error && (
          <p
            id="edit-room-error"
            role="alert"
            className="rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-text"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
