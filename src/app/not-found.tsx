import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import AuthCard from "@/components/AuthCard";

export const metadata: Metadata = {
  title: "Page Not Found",
};

export default function NotFound() {
  return (
    <AuthCard subtitle="Page not found" glowTone="accent">
      <div className="rounded-xl border border-border bg-canvas/70 p-4 mb-6">
        <div className="flex items-start gap-3">
          <Compass
            className="h-5 w-5 text-accent-text shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-text mb-1">
              404 — Route not found
            </h2>
            <p className="text-xs text-text-muted leading-relaxed">
              The page you are looking for does not exist or is not available in
              this environment.
            </p>
          </div>
        </div>
      </div>

      <Link
        href="/"
        className="w-full min-h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-hover px-4 py-2.5 text-sm font-medium text-on-accent shadow-sm transition duration-fast"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to PulseChat</span>
      </Link>
    </AuthCard>
  );
}
