"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Avatar } from "@/components/ui";
import { formatFullTimestamp, formatMessageTime } from "@/lib/messageGrouping";
import { formatSeenByText } from "@/lib/seenBy";
import type { RoomReadState } from "@/types/chat";

export interface SeenByIndicatorProps {
  readers: RoomReadState[];
  isDirect?: boolean;
  inline?: boolean;
}

export default function SeenByIndicator({
  readers,
  isDirect = false,
  inline = false,
}: SeenByIndicatorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  const text = formatSeenByText(readers);
  const hasReaders = readers.length > 0;
  const visibleAvatars = readers.slice(0, 3);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const wrapperClass = inline
    ? "relative h-5 inline-flex items-center justify-end gap-1.5"
    : "relative h-5 mt-1 flex items-center justify-end gap-1.5";

  if (isDirect && hasReaders) {
    const readAt = readers[0]?.readAt;
    return (
      <div className={wrapperClass}>
        <span
          className="inline-flex items-center px-1 text-2xs text-text-muted"
          title={readAt ? `Seen ${formatFullTimestamp(readAt)}` : undefined}
          suppressHydrationWarning
        >
          Seen
        </span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={wrapperClass}
      onMouseEnter={() => {
        if (hasReaders) setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
    >
      {hasReaders ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
          onClick={() => setOpen((v) => !v)}
          onFocus={() => setOpen(true)}
          onBlur={(e) => {
            if (!containerRef.current?.contains(e.relatedTarget as Node)) {
              setOpen(false);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-2xs text-text-muted hover:text-text-secondary transition duration-fast cursor-pointer"
        >
          <span className="flex items-center -space-x-1" aria-hidden="true">
            {visibleAvatars.map((reader) => (
              <Avatar
                key={reader.userId}
                name={reader.username}
                color={reader.avatarColor}
                image={reader.avatarImage}
                avatarMode={reader.avatarMode}
                size={16}
                decorative
                className="ring-1 ring-canvas"
              />
            ))}
          </span>
          <span>{text}</span>
        </button>
      ) : (
        <span className="inline-flex items-center gap-1 px-1 text-2xs text-text-muted">
          <Check className="h-3 w-3" aria-hidden="true" />
          <span>{text}</span>
        </span>
      )}

      {open && hasReaders && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Seen by details"
          className="absolute right-0 bottom-6 z-30 w-56 max-h-48 overflow-y-auto rounded-control border border-border bg-surface p-2 shadow-xl"
        >
          <p className="px-1.5 pb-1.5 mb-1 border-b border-border text-2xs font-semibold uppercase tracking-wider text-text-muted">
            Seen by ({readers.length})
          </p>
          <ul className="space-y-1">
            {readers.map((reader) => (
              <li
                key={reader.userId}
                className="flex items-center justify-between gap-2 px-1.5 py-1 text-xs"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Avatar
                    name={reader.username}
                    color={reader.avatarColor}
                    image={reader.avatarImage}
                    avatarMode={reader.avatarMode}
                    size={18}
                    decorative
                  />
                  <span className="truncate text-text-secondary">
                    {reader.username}
                  </span>
                </span>
                <time
                  dateTime={reader.readAt}
                  title={formatFullTimestamp(reader.readAt)}
                  suppressHydrationWarning
                  className="font-mono text-2xs text-text-muted shrink-0"
                >
                  {formatMessageTime(reader.readAt)}
                </time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
