"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import type { ChatMessage } from "@/types/chat";

export interface DeleteMessageDialogProps {
  open: boolean;
  message: ChatMessage | null;
  isOwnMessage: boolean;
  onConfirmDelete: (messageId: string) => Promise<string | null>;
  onClose: () => void;
}

export default function DeleteMessageDialog({
  open,
  message,
  isOwnMessage,
  onConfirmDelete,
  onClose,
}: DeleteMessageDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDeleting(false);
      setError(null);
    }
  }, [open, message?.id]);

  if (!message) return null;

  const preview =
    message.content.length > 140
      ? `${message.content.slice(0, 140).trimEnd()}…`
      : message.content;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDeleting(true);
    const err = await onConfirmDelete(message.id);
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
      title="Delete message"
      className="max-w-md"
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-danger/25 bg-danger-soft text-danger-text">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-text">
              {isOwnMessage
                ? "Delete this message?"
                : `Delete ${message.sender}'s message?`}
            </p>
            <p className="text-xs text-text-secondary leading-relaxed">
              The message content will be removed for everyone in this room and
              replaced with a deleted placeholder. This cannot be undone.
            </p>
          </div>
        </div>

        <blockquote className="rounded-control border border-border bg-surface-raised px-3 py-2 text-xs text-text-secondary break-words [overflow-wrap:anywhere]">
          <span className="block font-medium text-text mb-0.5">
            {message.sender}
          </span>
          <span>{preview}</span>
        </blockquote>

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
            loading={deleting}
          >
            {deleting ? "Deleting…" : "Delete message"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
