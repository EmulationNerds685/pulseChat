"use client";

import { useState, type CSSProperties } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/cn";
import type { MessageAttachment } from "@/types/chat";
import ImageLightbox from "./ImageLightbox";

export interface MessageAttachmentsProps {
  attachments: MessageAttachment[];
  isMe: boolean;
  standalone?: boolean;
}

const MAX_RENDERED_WIDTH_PX = 400;
const MAX_RENDERED_HEIGHT_PX = 320;

function computeAspectRatio(att: MessageAttachment): string {
  if (att.width && att.height && att.width > 0 && att.height > 0) {
    const ratio = Math.min(Math.max(att.width / att.height, 0.5), 2.5);
    return `${ratio.toFixed(3)} / 1`;
  }
  return "4 / 3";
}

function computeTileSizeStyle(
  att: MessageAttachment,
  isSingle: boolean
): CSSProperties {
  const maxW = isSingle ? MAX_RENDERED_WIDTH_PX : Math.floor((MAX_RENDERED_WIDTH_PX - 6) / 2);
  const maxH = MAX_RENDERED_HEIGHT_PX;

  if (att.width && att.height && att.width > 0 && att.height > 0) {
    // Scale down to fit within maxW x maxH without ever upscaling small images
    const scale = Math.min(1, maxW / att.width, maxH / att.height);
    const width = Math.max(1, Math.round(att.width * scale));
    const height = Math.max(1, Math.round(att.height * scale));
    return {
      aspectRatio: `${att.width} / ${att.height}`,
      width: `${width}px`,
      maxWidth: "100%",
      maxHeight: `${height}px`,
    };
  }

  return {
    aspectRatio: computeAspectRatio(att),
    maxWidth: `${maxW}px`,
    maxHeight: `${maxH}px`,
  };
}

function buildThumbnailUrl(url: string): string {
  if (url.startsWith("/api/attachments/") && !url.includes("?")) {
    return `${url}?w=640`;
  }
  return url;
}

export default function MessageAttachments({
  attachments,
  isMe,
  standalone = false,
}: MessageAttachmentsProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  if (attachments.length === 0) return null;

  const isSingle = attachments.length === 1;

  return (
    <>
      <div
        className={cn(
          "grid gap-1.5 max-w-full sm:max-w-[400px]",
          !standalone && "mt-1.5",
          isSingle ? "grid-cols-1" : "grid-cols-2",
          isMe ? "ml-auto" : "mr-auto"
        )}
      >
        {attachments.map((att, idx) => {
          const isBroken = Boolean(brokenIds[att.id]);
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              aria-label={`Open image ${att.fileName}`}
              style={computeTileSizeStyle(att, isSingle)}
              className="group/att relative block max-h-[280px] sm:max-h-[320px] overflow-hidden rounded-control bg-surface-raised/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
            >
              {isBroken ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center text-text-muted">
                  <ImageOff className="h-5 w-5" aria-hidden="true" />
                  <span className="text-2xs leading-tight break-all">
                    Image unavailable: {att.fileName}
                  </span>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={buildThumbnailUrl(att.url)}
                  alt={att.fileName}
                  width={att.width ?? undefined}
                  height={att.height ?? undefined}
                  loading="lazy"
                  decoding="async"
                  onError={() =>
                    setBrokenIds((prev) => ({ ...prev, [att.id]: true }))
                  }
                  className="h-full w-full max-w-full sm:max-w-[400px] max-h-[280px] sm:max-h-[320px] object-contain transition-transform duration-fast group-hover/att:scale-[1.02]"
                />
              )}
            </button>
          );
        })}
      </div>

      <ImageLightbox
        open={lightboxIndex !== null}
        attachments={attachments}
        initialIndex={lightboxIndex ?? 0}
        onClose={() => setLightboxIndex(null)}
      />
    </>
  );
}
