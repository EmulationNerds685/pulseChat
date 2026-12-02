"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Bell, Check, CheckCheck, Image as ImageIcon, Palette } from "lucide-react";
import { Avatar, Button, Input, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { AvatarMode } from "@/types/chat";
import { MAX_USERNAME_LENGTH } from "@/types/constants";

export const MENTION_NOTIFICATIONS_STORAGE_KEY =
  "pulsechat:mention-notifications";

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
  initialReadReceipts?: boolean;
  avatarImage?: string | null;
  onUpdateProfile: (
    name: string,
    avatarColor: string,
    avatarMode: AvatarMode,
    readReceipts?: boolean
  ) => Promise<string | null>;
}

function isDesktopNotificationSupported(): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  const isTouchOnly = Boolean(
    window.matchMedia?.("(hover: none) and (pointer: coarse)").matches
  );
  return !isTouchOnly;
}

export default function ProfileModal({
  open,
  onClose,
  initialName,
  initialColor,
  initialAvatarMode = "PHOTO",
  initialReadReceipts = true,
  avatarImage,
  onUpdateProfile,
}: ProfileModalProps) {
  const hasPhoto = Boolean(avatarImage);
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [mode, setMode] = useState<AvatarMode>(
    hasPhoto ? initialAvatarMode : "COLOR"
  );
  const [readReceipts, setReadReceipts] = useState(initialReadReceipts);
  const [desktopNotifications, setDesktopNotifications] = useState(false);
  const [notificationsSupported, setNotificationsSupported] = useState(true);
  const [notifHint, setNotifHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const swatchRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const modeRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setColor(initialColor);
      setMode(hasPhoto ? initialAvatarMode : "COLOR");
      setReadReceipts(initialReadReceipts);
      setError(null);
      setNotifHint(null);
      setSaving(false);
      if (typeof window !== "undefined") {
        setNotificationsSupported(isDesktopNotificationSupported());
        try {
          setDesktopNotifications(
            window.localStorage.getItem(MENTION_NOTIFICATIONS_STORAGE_KEY) ===
            "true"
          );
        } catch {
          setDesktopNotifications(false);
        }
      }
    }
  }, [
    open,
    initialName,
    initialColor,
    initialAvatarMode,
    initialReadReceipts,
    hasPhoto,
  ]);

  const effectiveMode: AvatarMode = hasPhoto ? mode : "COLOR";
  const colorPickerEnabled = effectiveMode === "COLOR";

  const handleToggleDesktopNotifications = async () => {
    setNotifHint(null);
    if (desktopNotifications) {
      setDesktopNotifications(false);
      try {
        window.localStorage.setItem(MENTION_NOTIFICATIONS_STORAGE_KEY, "false");
      } catch {
        // Ignore storage restrictions
      }
      return;
    }

    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifHint("Desktop notifications are not supported in this browser.");
      return;
    }

    let permission = Notification.permission;
    if (permission === "default") {
      try {
        permission = await Notification.requestPermission();
      } catch {
        permission = "denied";
      }
    }

    if (permission === "granted") {
      setDesktopNotifications(true);
      try {
        window.localStorage.setItem(MENTION_NOTIFICATIONS_STORAGE_KEY, "true");
      } catch {
        // Ignore storage restrictions
      }
    } else {
      setDesktopNotifications(false);
      setNotifHint("Notification permission was blocked by your browser.");
    }
  };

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
    const err = await onUpdateProfile(
      trimmed,
      color,
      effectiveMode,
      readReceipts
    );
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
      className="max-w-md max-h-[90dvh] overflow-y-auto"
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
            decorative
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
              "grid grid-cols-4 gap-3 justify-items-center",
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
                    "flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-fast",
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
                      className="h-4 w-4 text-on-accent"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Read receipts reciprocal switch */}
        <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface-raised/60 p-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-surface border border-border text-text-secondary">
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p
                id="profile-read-receipts-label"
                className="text-xs font-medium text-text"
              >
                Send read receipts
              </p>
              <p className="text-2xs text-text-muted leading-snug">
                Reciprocal: turning this off hides when you read messages and
                hides others&apos; read receipts from you.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={readReceipts}
            aria-labelledby="profile-read-receipts-label"
            onClick={() => setReadReceipts((v) => !v)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-fast cursor-pointer",
              readReceipts
                ? "bg-accent"
                : "bg-surface border border-border-strong"
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 rounded-full bg-on-accent shadow-sm transition-transform duration-fast",
                readReceipts ? "translate-x-6" : "translate-x-1"
              )}
            />
          </button>
        </div>

        {/* Opt-in desktop notifications for mentions (localStorage only) */}
        <div className="space-y-1.5">
          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-control border border-border bg-surface-raised/60 p-3",
              !notificationsSupported && "opacity-60"
            )}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-surface border border-border text-text-secondary">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p
                  id="profile-desktop-notif-label"
                  className="text-xs font-medium text-text"
                >
                  Desktop notifications for mentions
                </p>
                <p className="text-2xs text-text-muted leading-snug">
                  {notificationsSupported
                    ? "Notify in this browser when someone mentions you while the tab is hidden."
                    : "Not supported on this device"}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={notificationsSupported ? desktopNotifications : false}
              aria-labelledby="profile-desktop-notif-label"
              disabled={!notificationsSupported}
              onClick={() => {
                if (notificationsSupported) {
                  void handleToggleDesktopNotifications();
                }
              }}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-fast",
                notificationsSupported ? "cursor-pointer" : "cursor-not-allowed",
                notificationsSupported && desktopNotifications
                  ? "bg-accent"
                  : "bg-surface border border-border-strong"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 rounded-full bg-on-accent shadow-sm transition-transform duration-fast",
                  notificationsSupported && desktopNotifications
                    ? "translate-x-6"
                    : "translate-x-1"
                )}
              />
            </button>
          </div>
          {notificationsSupported && notifHint && (
            <p role="status" className="text-2xs text-warning-text px-1">
              {notifHint}
            </p>
          )}
        </div>

        <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-surface flex justify-end gap-2 border-t border-border">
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
