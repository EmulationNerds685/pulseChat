import Link from "next/link";
import { AlertTriangle, ArrowLeft, MessageSquare } from "lucide-react";

const ERROR_MESSAGES: Record<string, { title: string; description: string }> = {
  OAuthAccountNotLinked: {
    title: "Account already exists",
    description:
      "This email is already registered with another sign-in provider (such as GitHub). Please sign in with the provider you originally used.",
  },
  AccessDenied: {
    title: "Access denied",
    description:
      "You cancelled the sign-in request or do not have permission to sign in.",
  },
  OAuthCallbackError: {
    title: "Sign-in callback failed",
    description:
      "We could not complete authentication with the provider. Please try again.",
  },
  Configuration: {
    title: "Authentication configuration error",
    description:
      "There is a server configuration issue with this sign-in provider. Please contact the administrator.",
  },
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const info = (error && ERROR_MESSAGES[error]) || {
    title: "Unable to sign in",
    description:
      "An unexpected authentication error occurred. Please try signing in again.",
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-[36rem] rounded-full bg-rose-600/10 blur-3xl" />

      <div className="w-full max-w-md rounded-2xl border border-zinc-800/80 bg-zinc-900/80 backdrop-blur-xl p-7 shadow-2xl relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              PulseChat
            </h1>
            <p className="text-xs text-zinc-400">Authentication error</p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 mb-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-amber-200 mb-1">
                {info.title}
              </h2>
              <p className="text-xs text-amber-100/80 leading-relaxed">
                {info.description}
              </p>
            </div>
          </div>
        </div>

        <Link
          href="/"
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-600/20 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}
