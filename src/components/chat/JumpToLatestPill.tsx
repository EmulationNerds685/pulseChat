"use client";

import { ChevronDown } from "lucide-react";

export interface JumpToLatestPillProps {
  count: number;
  onClick: () => void;
}

export default function JumpToLatestPill({
  count,
  onClick,
}: JumpToLatestPillProps) {
  const label =
    count === 1
      ? "Jump to latest (1 new message)"
      : `Jump to latest (${count} new messages)`;

  return (
    <div aria-live="polite" className="flex justify-center">
      {count > 0 && (
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-accent-hover/40 bg-accent hover:bg-accent-hover px-3.5 py-1.5 text-xs font-medium text-on-accent shadow-lg transition duration-fast cursor-pointer"
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Jump to latest · {count} new
          </span>
        </button>
      )}
    </div>
  );
}
