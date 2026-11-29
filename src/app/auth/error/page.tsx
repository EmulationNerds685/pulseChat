import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import AuthCard from "@/components/AuthCard";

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
    <AuthCard subtitle="Authentication error" glowTone="danger">
      <div className="rounded-xl border border-warning/30 bg-warning-soft p-4 mb-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-warning-text mb-1">
              {info.title}
            </h2>
            <p className="text-xs text-warning-text/90 leading-relaxed">
              {info.description}
            </p>
          </div>
        </div>
      </div>

      <Link
        href="/"
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-hover px-4 py-2.5 text-sm font-medium text-on-accent shadow-lg transition duration-fast"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Sign In
      </Link>
    </AuthCard>
  );
}
