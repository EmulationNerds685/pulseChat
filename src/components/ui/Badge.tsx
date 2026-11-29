"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface BadgeProps {
  variant?: "count" | "status";
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<BadgeProps["tone"]>, string> = {
  neutral: "bg-surface-raised text-text-secondary",
  accent: "bg-accent-soft text-text",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-danger-soft text-danger-text",
};

export function Badge({
  variant = "count",
  tone = "neutral",
  children,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium",
        variant === "count" ? "px-1.5 py-0.5 text-xs" : "px-2.5 py-0.5 text-2xs",
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
