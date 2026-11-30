"use client";

import { useEffect, useState } from "react";
import { Hash, Lock } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import { slugifyRoomName } from "@/lib/roomSlug";
import {
  MAX_ROOM_DESCRIPTION_LENGTH,
  MAX_ROOM_NAME_LENGTH,
} from "@/types/constants";

export interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
  onCreateRoom: (
    name: string,
    description: string,
    isPrivate: boolean
  ) => Promise<string | null>;
}

export default function CreateRoomModal({
  open,
  onClose,
  onCreateRoom,
}: CreateRoomModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setIsPrivate(false);
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const slugPreview = slugifyRoomName(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slugPreview) {
      setError("Enter a valid room name.");
      return;
    }
    setError(null);
    setSubmitting(true);
    const err = await onCreateRoom(name, description, isPrivate);
    setSubmitting(false);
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
        if (!submitting) onClose();
      }}
      title="Create a room"
      description="Rooms are where your team communicates around a topic."
      className="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="create-room-name"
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
              id="create-room-name"
              type="text"
              required
              maxLength={MAX_ROOM_NAME_LENGTH}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="design-critique"
              aria-invalid={Boolean(error)}
              aria-describedby={
                error
                  ? "create-room-error create-room-hint"
                  : "create-room-hint"
              }
              className="w-full rounded-control border border-border bg-canvas pl-9 pr-3 py-2 text-sm font-mono text-text placeholder:text-text-muted focus:border-accent-hover/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover transition duration-fast"
            />
          </div>
          <p id="create-room-hint" className="text-2xs text-text-muted">
            {slugPreview ? (
              <>
                Channel slug:{" "}
                <span className="font-mono text-text-secondary">
                  #{slugPreview}
                </span>
              </>
            ) : (
              "Lowercase letters, numbers, and hyphens only."
            )}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="create-room-description"
              className="block text-xs font-medium text-text-secondary"
            >
              Description (optional)
            </label>
            <span className="font-mono text-2xs text-text-muted tabular-nums">
              {description.length}/{MAX_ROOM_DESCRIPTION_LENGTH}
            </span>
          </div>
          <textarea
            id="create-room-description"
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
                id="create-room-private-label"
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
            aria-labelledby="create-room-private-label"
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
            id="create-room-error"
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
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={submitting}>
            {submitting ? "Creating…" : "Create room"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
