"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { MessageSquare, ShieldCheck } from "lucide-react";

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

interface JoinScreenProps {
  error?: string | null;
}

export default function JoinScreen({ error }: JoinScreenProps) {
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);

  const handleSignIn = async (provider: "github" | "google") => {
    setLoadingProvider(provider);
    await signIn(provider, { callbackUrl: "/" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-[36rem] rounded-full bg-indigo-600/15 blur-3xl" />

      <div className="w-full max-w-md rounded-2xl border border-zinc-800/80 bg-zinc-900/80 backdrop-blur-xl p-7 shadow-2xl relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              PulseChat
            </h1>
            <p className="text-xs text-zinc-400">
              Sign in to join real-time rooms
            </p>
          </div>
        </div>

        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          Authenticate with GitHub or Google to access public and private
          channels, persist your message history, and customize your display
          name and avatar color.
        </p>

        {error && (
          <p className="mb-4 rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => handleSignIn("github")}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700/90 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-zinc-100 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <GitHubIcon />
            <span>
              {loadingProvider === "github"
                ? "Redirecting to GitHub…"
                : "Continue with GitHub"}
            </span>
          </button>

          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => handleSignIn("google")}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700/90 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-zinc-100 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <GoogleIcon />
            <span>
              {loadingProvider === "google"
                ? "Redirecting to Google…"
                : "Continue with Google"}
            </span>
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-zinc-800/80 flex items-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="h-4 w-4 text-emerald-500/80 shrink-0" />
          <span>Secured with database-backed sessions via Auth.js</span>
        </div>
      </div>
    </div>
  );
}
