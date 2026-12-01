"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ImageOff } from "lucide-react";
import { IconButton, Modal } from "@/components/ui";
import type { MessageAttachment } from "@/types/chat";

export interface ImageLightboxProps {
  open: boolean;
  attachments: MessageAttachment[];
  initialIndex: number;
  onClose: () => void;
}

export default function ImageLightbox({
  open,
  attachments,
  initialIndex,
  onClose,
}: ImageLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) {
      setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, attachments.length - 1)));
    }
  }, [open, initialIndex, attachments.length]);

  useEffect(() => {
    if (!open || attachments.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIndex((i) => (i - 1 + attachments.length) % attachments.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIndex((i) => (i + 1) % attachments.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, attachments.length]);

  const current = attachments[index];
  if (!open || !current) return null;

  const hasMultiple = attachments.length > 1;
  const isBroken = Boolean(failedIds[current.id]);
  const downloadUrl =
    current.url.startsWith("/api/attachments/") && !current.url.includes("?")
      ? `${current.url}?download=1`
      : current.url;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={current.fileName || "Image preview"}
      className="max-w-4xl"
    >
      <div className="space-y-3">
        <div className="relative flex min-h-[240px] max-h-[70dvh] items-center justify-center rounded-control border border-border bg-canvas overflow-hidden">
          {isBroken ? (
            <div className="flex flex-col items-center gap-2 p-8 text-text-muted">
              <ImageOff className="h-8 w-8" aria-hidden="true" />
              <p className="text-sm">Image could not be loaded.</p>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={current.url}
              alt={current.fileName}
              onError={() =>
                setFailedIds((prev) => ({ ...prev, [current.id]: true }))
              }
              className="max-h-[70dvh] max-w-full object-contain"
            />
          )}

          {hasMultiple && (
            <>
              <IconButton
                variant="secondary"
                aria-label="Previous image"
                onClick={() =>
                  setIndex(
                    (i) => (i - 1 + attachments.length) % attachments.length
                  )
                }
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-surface/90 shadow-md"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton
                variant="secondary"
                aria-label="Next image"
                onClick={() =>
                  setIndex((i) => (i + 1) % attachments.length)
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-surface/90 shadow-md"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-text-secondary">
          <div className="flex items-center gap-2 min-w-0">
            {hasMultiple && (
              <span className="font-mono text-2xs text-text-muted shrink-0">
                {index + 1} / {attachments.length}
              </span>
            )}
            {current.width && current.height && (
              <span className="font-mono text-2xs text-text-muted shrink-0">
                {current.width}×{current.height}
              </span>
            )}
          </div>
          <a
            href={downloadUrl}
            download={current.fileName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-raised px-2.5 py-1.5 text-xs font-medium text-text hover:border-border-strong transition duration-fast"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download</span>
          </a>
        </div>
      </div>
    </Modal>
  );
}
