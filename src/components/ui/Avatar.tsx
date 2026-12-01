"use client";

import Image from "next/image";
import { cn } from "@/lib/cn";
import type { AvatarMode } from "@/types/chat";

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarVariant = "auto" | "photo" | "color";
export type AvatarStatus = "online" | "reconnecting" | "offline";

export interface AvatarProps {
  name: string;
  color: string;
  image?: string | null;
  avatarMode?: AvatarMode;
  size?: AvatarSize | number;
  variant?: AvatarVariant;
  status?: AvatarStatus;
  decorative?: boolean;
  className?: string;
}

const SIZE_MAP: Record<AvatarSize, { px: number; textClass: string }> = {
  sm: { px: 28, textClass: "text-2xs" },
  md: { px: 32, textClass: "text-xs" },
  lg: { px: 40, textClass: "text-sm" },
};

export function Avatar({
  name,
  color,
  image,
  avatarMode,
  size = "md",
  variant = "auto",
  status,
  decorative = false,
  className,
}: AvatarProps) {
  const resolved =
    typeof size === "number"
      ? { px: size, textClass: size <= 28 ? "text-2xs" : "text-xs" }
      : SIZE_MAP[size];

  const effectiveVariant: AvatarVariant =
    avatarMode === "COLOR"
      ? "color"
      : avatarMode === "PHOTO"
        ? "photo"
        : variant;

  const showPhoto =
    Boolean(image) &&
    (effectiveVariant === "auto" || effectiveVariant === "photo");

  const avatarEl = showPhoto ? (
    <Image
      src={image!}
      alt={decorative ? "" : name}
      aria-hidden={decorative || undefined}
      width={resolved.px}
      height={resolved.px}
      className={cn(
        "rounded-full object-cover shrink-0 shadow-sm",
        className
      )}
      style={{ width: resolved.px, height: resolved.px }}
    />
  ) : (
    <div
      aria-hidden={decorative || undefined}
      className={cn(
        "rounded-full shrink-0 flex items-center justify-center font-bold text-on-accent shadow-sm",
        resolved.textClass,
        className
      )}
      style={{
        backgroundColor: color,
        width: resolved.px,
        height: resolved.px,
      }}
      title={decorative ? undefined : name}
    >
      {getInitials(name)}
    </div>
  );

  if (!status) return avatarEl;

  return (
    <div className="relative shrink-0">
      {avatarEl}
      <span
        aria-hidden="true"
        className={cn(
          "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface",
          status === "online"
            ? "bg-success"
            : status === "reconnecting"
              ? "bg-warning"
              : "bg-surface border border-text-muted"
        )}
      />
    </div>
  );
}
