"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, Image as ImageIcon, Palette } from "lucide-react";
import { Avatar, Button, Input, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { AvatarMode } from "@/types/chat";
import { MAX_USERNAME_LENGTH } from "@/types/constants";

export const AVATAR_SWATCHES: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#6366f1", label: "Indigo" },
  { hex: "#ec4899", label: "Pink" },
  { hex: "#10b981", label: "Emerald" },
  { hex: "#f59e0b", label: "Amber" },
  { hex: "#06b6d4", label: "Cyan" },
  { hex: "#8b5cf6", label: "Violet" },
  { hex: "#f43f5e", label: "Rose" },
  { hex: "#3b82f6", label: "Blue" },
];

export interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  initialName: string;
  initialColor: string;
  initialAvatarMode?: AvatarMode;
  avatarImage?: string | null;
  onUpdateProfile: (
    name: string,
    avatarColor: string,
    avatarMode: AvatarMode
  ) => Promise<string | null>;
}

export default function ProfileModal({
  open,
  onClose,
  initialName,
  initialColor,
  initialAvatarMode = "PHOTO",
  avatarImage,
  onUpdateProfile,
}: ProfileModalProps) {
  const hasPhoto = Boolean(avatarImage);
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [mode, setMode] = useState<AvatarMode>(
    hasPhoto ? initialAvatarMode : "COLOR"
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const swatchRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const modeRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setColor(initialColor);
      setMode(hasPhoto ? initialAvatarMode : "COLOR");
      setError(null);
      setSaving(false);
    }
  }, [open, initialName, initialColor, initialAvatarMode, hasPhoto]);

  const effectiveMode: AvatarMode = hasPhoto ? mode : "COLOR";
  const colorPickerEnabled = effectiveMode === "COLOR";

  const handleModeKeyDown = (
    index: number,
    e: KeyboardEvent<HTMLButtonElement>
  ) => {
    if (
      e.key === "ArrowRight" ||
      e.key === "ArrowDown" ||
      e.key === "ArrowLeft" ||
      e.key === "ArrowUp"
    ) {
      e.preventDefault();
      const nextIdx = index === 0 ? 1 : 0;
      const nextMode: AvatarMode = nextIdx === 0 ? "PHOTO" : "COLOR";
      setMode(nextMode);
      modeRefs.current[nextIdx]?.focus();
    }
  };

  const handleSwatchKeyDown = (
    index: number,
    e: KeyboardEvent<HTMLButtonElement>
  ) => {
    if (!colorPickerEnabled) return;
    const count = AVATAR_SWATCHES.length;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (index + 1) % count;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (index - 1 + count) % count;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = count - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setColor(AVATAR_SWATCHES[nextIdx].hex);
      swatchRefs.current[nextIdx]?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Display name is required.");
      return;
    }
    setError(null);
    setSaving(true);
    const err = await onUpdateProfile(trimmed, color, effectiveMode);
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
      title="Profile settings"
      className="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Live avatar preview */}
        <div className="flex items-center gap-3.5 rounded-control border border-border bg-canvas/70 p-3">
          <Avatar
            name={name.trim() || initialName}
            color={color}
            image={avatarImage}
            avatarMode={effectiveMode}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-text truncate">
                {name.trim() || initialName}
              </span>
              <span className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-2xs text-text-muted shrink-0">
                (you)
              </span>
            </div>
            <p className="text-2xs text-text-muted mt-0.5">
              {effectiveMode === "PHOTO"
                ? "Showing your OAuth profile photo"
                : "Showing colored initials"}
            </p>
          </div>
        </div>

        <Input
          label="Display name"
          type="text"
          required
          autoComplete="name"
          maxLength={MAX_USERNAME_LENGTH}
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Your display name"
          hint={`Up to ${MAX_USERNAME_LENGTH} characters.`}
        />

        {/* Avatar mode segmented control (photo option hidden if user has no image) */}
        {hasPhoto && (
          <div className="space-y-2">
            <span
              id="avatar-style-label"
              className="block text-xs font-medium text-text-secondary"
            >
              Avatar style
            </span>
            <div
              role="radiogroup"
              aria-labelledby="avatar-style-label"
              className="grid grid-cols-2 gap-1 rounded-control border border-border bg-canvas p-1"
            >
              <button
                ref={(el) => {
                  modeRefs.current[0] = el;
                }}
                type="button"
                role="radio"
                tabIndex={effectiveMode === "PHOTO" ? 0 : -1}
                aria-checked={effectiveMode === "PHOTO"}
                onKeyDown={(e) => handleModeKeyDown(0, e)}
                onClick={() => setMode("PHOTO")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-control px-3 py-2 text-xs font-medium transition duration-fast cursor-pointer",
                  effectiveMode === "PHOTO"
                    ? "bg-accent-soft text-text border border-accent-hover/40"
                    : "text-text-muted hover:text-text"
                )}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>OAuth photo</span>
              </button>
              <button
                ref={(el) => {
                  modeRefs.current[1] = el;
                }}
                type="button"
                role="radio"
                tabIndex={effectiveMode === "COLOR" ? 0 : -1}
                aria-checked={effectiveMode === "COLOR"}
                onKeyDown={(e) => handleModeKeyDown(1, e)}
                onClick={() => setMode("COLOR")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-control px-3 py-2 text-xs font-medium transition duration-fast cursor-pointer",
                  effectiveMode === "COLOR"
                    ? "bg-accent-soft text-text border border-accent-hover/40"
                    : "text-text-muted hover:text-text"
                )}
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Color initials</span>
              </button>
            </div>
          </div>
        )}

        {/* 8-color swatch radio picker */}
        <div className="space-y-2">
          <span
            id="avatar-color-label"
            className="block text-xs font-medium text-text-secondary"
          >
            Initials color
          </span>
          <div
            role="radiogroup"
            aria-labelledby="avatar-color-label"
            className={cn(
              "flex flex-wrap items-center gap-2.5",
              !colorPickerEnabled && "opacity-45"
            )}
          >
            {AVATAR_SWATCHES.map((swatch, index) => {
              const selected = color.toLowerCase() === swatch.hex;
              return (
                <button
                  ref={(el) => {
                    swatchRefs.current[index] = el;
                  }}
                  key={swatch.hex}
                  type="button"
                  role="radio"
                  tabIndex={
                    colorPickerEnabled && (selected || index === 0) ? 0 : -1
                  }
                  aria-checked={selected}
                  aria-label={swatch.label}
                  disabled={!colorPickerEnabled}
                  onKeyDown={(e) => handleSwatchKeyDown(index, e)}
                  onClick={() => setColor(swatch.hex)}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-fast",
                    colorPickerEnabled
                      ? "cursor-pointer hover:scale-105"
                      : "cursor-not-allowed",
                    selected &&
                      "scale-105 ring-2 ring-text ring-offset-2 ring-offset-surface"
                  )}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 text-on-accent"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p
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
