import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import AuthCard from "@/components/AuthCard";
import { getAuthErrorInfo } from "@/lib/authErrors";

export interface AuthErrorViewProps {
  errorCode?: string | null;
}

export default function AuthErrorView({ errorCode }: AuthErrorViewProps) {
  const info = getAuthErrorInfo(errorCode);

  return (
    <AuthCard subtitle="Authentication error" glowTone="warning">
      <div className="rounded-xl border border-warning/30 bg-warning-soft p-4 mb-4">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="h-5 w-5 text-warning shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-warning-text mb-1">
              {info.title}
            </h2>
            <p className="text-xs text-warning-text/90 leading-relaxed">
              {info.description}
            </p>
          </div>
        </div>
      </div>

      <div className="mb-6 flex items-center justify-between rounded-control border border-border bg-canvas/70 px-3 py-2">
        <span className="text-2xs text-text-muted">Error code</span>
        <code className="font-mono text-2xs text-text-secondary">
          {info.code}
        </code>
      </div>

      <Link
        href="/"
        className="w-full min-h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-hover px-4 py-2.5 text-sm font-medium text-on-accent shadow-sm transition duration-fast"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to sign in</span>
      </Link>
    </AuthCard>
  );
}
