"use client";

import { forwardRef } from "react";
import { Button, type ButtonProps } from "./Button";

export interface IconButtonProps
  extends Omit<ButtonProps, "size" | "aria-label"> {
  "aria-label": string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton({ variant = "ghost", ...rest }, ref) {
    return <Button ref={ref} variant={variant} size="icon" {...rest} />;
  }
);
