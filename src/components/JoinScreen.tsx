"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import AuthCard from "@/components/AuthCard";
import { Button } from "@/components/ui";
import { getAuthErrorInfo } from "@/lib/authErrors";

export const AVATAR_COLORS = [
  "#6366f1", // indigo
  "#ec4899", // pink
  "#10b981", // emerald
  "#f59e0b", // amber
  "#06b6d4", // cyan
  "#8b5cf6", // violet
  "#f43f5e", // rose
  "#3b82f6", // blue
];

function GitHubIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.69-3.77H1.37v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.37 14.32a7.2 7.2 0 0 1 0-4.64v-3.1H1.37a12 12 0 0 0 0 10.84l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.37 6.58l4 3.1A7.15 7.15 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

export interface JoinScreenProps {
  error?: string | null;
}

export default function JoinScreen({ error }: JoinScreenProps) {
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);
  const [queryErrorCode, setQueryErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("error");
    if (code) setQueryErrorCode(code);
  }, []);

  const handleSignIn = async (provider: "github" | "google") => {
    setLoadingProvider(provider);
    await signIn(provider, { callbackUrl: "/" });
  };

  const mappedQueryError = queryErrorCode
    ? getAuthErrorInfo(queryErrorCode)
    : null;
  const visibleError = error || mappedQueryError?.description || null;

  return (
    <AuthCard subtitle="Real-time multi-room chat" showPreview>
      <p className="text-sm text-text-secondary mb-6 leading-relaxed">
        Sign in with GitHub or Google to join real-time rooms, create private
        channels, and keep your message history.
      </p>

      {visibleError && (
        <div
          role="alert"
          className="mb-5 rounded-control bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-text leading-relaxed"
        >
          {mappedQueryError && !error && (
            <p className="font-semibold mb-0.5">{mappedQueryError.title}</p>
          )}
          <p>{visibleError}</p>
        </div>
      )}

      <div className="space-y-3">
        <Button
          variant="secondary"
          disabled={loadingProvider !== null}
          loading={loadingProvider === "github"}
          onClick={() => handleSignIn("github")}
          className="w-full min-h-10 rounded-xl"
        >
          {loadingProvider !== "github" && <GitHubIcon />}
          <span>
            {loadingProvider === "github"
              ? "Redirecting…"
              : "Continue with GitHub"}
          </span>
        </Button>

        <Button
          variant="secondary"
          disabled={loadingProvider !== null}
          loading={loadingProvider === "google"}
          onClick={() => handleSignIn("google")}
          className="w-full min-h-10 rounded-xl"
        >
          {loadingProvider !== "google" && <GoogleIcon />}
          <span>
            {loadingProvider === "google"
              ? "Redirecting…"
              : "Continue with Google"}
          </span>
        </Button>
      </div>

      <div className="mt-6 pt-4 border-t border-border text-xs text-text-muted flex items-center justify-between gap-2">
        <span>Open-source Next.js + Socket.IO chat</span>
        <a
          href="https://github.com/EmulationNerds685/pulseChat#readme"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-text hover:text-accent-hover underline underline-offset-2 shrink-0"
        >
          README
        </a>
      </div>
    </AuthCard>
  );
}
