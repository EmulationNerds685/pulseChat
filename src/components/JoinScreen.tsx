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
            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-600/20 transition cursor-pointer disabled:cursor-not-allowed"
          >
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
