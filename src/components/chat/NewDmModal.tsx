"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Avatar, Modal, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { DmUserSummary } from "@/types/chat";
import {
  DM_SEARCH_DEBOUNCE_MS,
  DM_SEARCH_MAX_LENGTH,
  DM_SEARCH_MIN_LENGTH,
} from "@/types/constants";

export interface NewDmModalProps {
  open: boolean;
  onClose: () => void;
  onSearchUsers: (
    query: string
  ) => Promise<{ ok: boolean; users?: DmUserSummary[]; error?: string }>;
  onStartDm: (userId: string) => Promise<string | null>;
}

export default function NewDmModal({
  open,
  onClose,
  onSearchUsers,
  onStartDm,
}: NewDmModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DmUserSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const listboxId = useId();

  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setLoading(false);
      setStarting(false);
      setError(null);
      setHasSearched(false);
      setActiveIdx(0);
      requestSeqRef.current += 1;
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < DM_SEARCH_MIN_LENGTH) {
      setResults([]);
      setLoading(false);
      setError(null);
      setHasSearched(false);
      setActiveIdx(0);
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      void onSearchUsers(trimmed)
        .then((res) => {
          if (requestSeqRef.current !== seq) return;
          setLoading(false);
          setHasSearched(true);
          if (res.ok) {
            setResults(res.users ?? []);
            setActiveIdx(0);
          } else {
            setResults([]);
            setError(res.error || "Could not search users.");
          }
        })
        .catch(() => {
          if (requestSeqRef.current !== seq) return;
          setLoading(false);
          setHasSearched(true);
          setResults([]);
          setError("Could not search users.");
        });
    }, DM_SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [open, query, onSearchUsers]);

  const handleSelect = async (user: DmUserSummary) => {
    if (starting) return;
    setStarting(true);
    setError(null);
    const err = await onStartDm(user.id);
    setStarting(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  const showListbox = !loading && !error && hasSearched && results.length > 0;
  const activeOptionId =
    showListbox && results[activeIdx]
      ? `${listboxId}-opt-${results[activeIdx].id}`
      : undefined;

  const statusAnnouncement = loading
    ? "Searching users"
    : error
      ? error
      : hasSearched
        ? results.length === 0
          ? "No users found"
          : `${results.length} ${results.length === 1 ? "user" : "users"} found`
        : "";

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!starting) onClose();
      }}
      title="New message"
      description="Search for someone you share a channel with."
      className="max-w-md"
    >
      <div className="space-y-3">
        <div
          role="combobox"
          aria-label="Search users"
          aria-haspopup="listbox"
          aria-expanded={showListbox}
          aria-controls={showListbox ? listboxId : undefined}
          className="relative flex items-center rounded-control border border-border bg-canvas px-3 focus-within:border-accent-hover focus-within:ring-2 focus-within:ring-accent-soft"
        >
          <Search
            className="h-4 w-4 text-text-muted shrink-0 mr-2"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (!showListbox) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => (i + 1) % results.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => (i - 1 + results.length) % results.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                const chosen = results[activeIdx];
                if (chosen) void handleSelect(chosen);
              }
            }}
            maxLength={DM_SEARCH_MAX_LENGTH}
            disabled={starting}
            autoComplete="off"
            aria-autocomplete="list"
            aria-controls={showListbox ? listboxId : undefined}
            aria-activedescendant={activeOptionId}
            aria-label="Search by display name"
            placeholder="Search by display name…"
            className="w-full h-10 bg-transparent text-sm text-text placeholder:text-text-muted focus:outline-none"
          />
          {loading && <Spinner size="sm" className="ml-2 shrink-0" />}
        </div>

        <div className="min-h-[120px] max-h-60 overflow-y-auto">
          {error && (
            <p
              role="alert"
              className="rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-text"
            >
              {error}
            </p>
          )}

          {!error && !loading && !hasSearched && (
            <p className="px-2 py-6 text-center text-xs text-text-muted">
              Type at least {DM_SEARCH_MIN_LENGTH} characters to find a member.
            </p>
          )}

          {!error && loading && (
            <p className="px-2 py-6 text-center text-xs text-text-muted">
              Searching…
            </p>
          )}

          {!error && !loading && hasSearched && results.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-text-muted">
              No matching users found.
            </p>
          )}

          {showListbox && (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Matching users"
              className="space-y-1"
            >
              {results.map((user, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <div
                    key={user.id}
                    id={`${listboxId}-opt-${user.id}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => void handleSelect(user)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-control px-2.5 py-2 text-sm cursor-pointer transition duration-fast",
                      isActive
                        ? "bg-accent-soft text-text font-medium"
                        : "text-text-secondary hover:bg-surface-raised"
                    )}
                  >
                    <Avatar
                      name={user.name}
                      color={user.avatarColor}
                      image={user.image}
                      avatarMode={user.avatarMode}
                      size="sm"
                      decorative
                    />
                    <span className="truncate">{user.name}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <span className="sr-only" aria-live="polite">
          {statusAnnouncement}
        </span>
      </div>
    </Modal>
  );
}
