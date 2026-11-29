"use client";

import { useState } from "react";
import { AVATAR_COLORS } from "@/components/JoinScreen";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { MAX_USERNAME_LENGTH } from "@/types/constants";

interface ProfileSettingsFormProps {
  initialName: string;
  initialColor: string;
  onUpdateProfile: (name: string, avatarColor: string) => Promise<string | null>;
  onCancel: () => void;
}

export default function ProfileSettingsForm({
  initialName,
  initialColor,
  onUpdateProfile,
  onCancel,
}: ProfileSettingsFormProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const err = await onUpdateProfile(name, color);
    setSaving(false);
    if (err) {
      setError(err);
    } else {
      onCancel();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-3 border-t border-border bg-canvas/90 space-y-2.5"
    >
      <div className="text-2xs font-semibold uppercase tracking-wider text-text-muted">
        Profile Settings
      </div>
      <Input
        type="text"
        maxLength={MAX_USERNAME_LENGTH}
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Display name"
      />
      <div className="flex items-center gap-1.5">
        {AVATAR_COLORS.map((swatch) => (
          <button
            key={swatch}
            type="button"
            onClick={() => setColor(swatch)}
            aria-label={`Select color ${swatch}`}
            className={cn(
              "h-5 w-5 rounded-full transition-transform cursor-pointer",
              color === swatch
                ? "scale-110 ring-2 ring-text ring-offset-1 ring-offset-canvas"
                : "opacity-75 hover:opacity-100"
            )}
            style={{ backgroundColor: swatch }}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="text-2xs text-danger-text">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
