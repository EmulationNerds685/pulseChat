"use client";

import { X } from "lucide-react";
import { IconButton } from "@/components/ui";

interface NoticeBannerProps {
  notice: string | null | undefined;
  onDismiss?: () => void;
}

export default function NoticeBanner({ notice, onDismiss }: NoticeBannerProps) {
  if (!notice) return null;

  return (
    <div
      role="status"
      className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2 text-xs text-warning-text"
    >
      <span>{notice}</span>
      {onDismiss && (
        <IconButton
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="min-h-6 min-w-6 p-1 text-warning-text/90 hover:text-warning-text hover:bg-transparent"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </IconButton>
      )}
    </div>
  );
}
