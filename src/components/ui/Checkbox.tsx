"use client";

import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  containerClassName?: string;
}

export function Checkbox({
  label,
  id,
  className,
  containerClassName,
  ...rest
}: CheckboxProps) {
  const autoId = useId();
  const checkboxId = id ?? autoId;

  return (
    <label
      htmlFor={checkboxId}
      className={cn(
        "flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none",
        containerClassName
      )}
    >
      <input
        id={checkboxId}
        type="checkbox"
        className={cn(
          "h-3.5 w-3.5 rounded border-border-strong bg-surface accent-accent cursor-pointer",
          className
        )}
        {...rest}
      />
      <span>{label}</span>
    </label>
  );
}
