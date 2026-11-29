"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import AuthCard from "@/components/AuthCard";
import { Button } from "@/components/ui";

export interface AppErrorViewProps {
  onRetry: () => void;
}

export function AppErrorView({ onRetry }: AppErrorViewProps) {
  return (
    <AuthCard subtitle="Unexpected error" glowTone="danger">
      <div className="rounded-xl border border-danger/30 bg-danger-soft p-4 mb-6">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="h-5 w-5 text-danger-text shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-danger-text mb-1">
              Something went wrong
            </h2>
            <p className="text-xs text-text-secondary leading-relaxed">
              An unexpected error interrupted this view. Try again to reload the
              workspace.
            </p>
          </div>
        </div>
      </div>

      <Button
        variant="primary"
        onClick={onRetry}
        className="w-full min-h-10 rounded-xl"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>Try again</span>
      </Button>
    </AuthCard>
  );
}

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <AppErrorView onRetry={reset} />;
}
