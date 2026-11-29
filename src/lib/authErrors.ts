export interface AuthErrorInfo {
  code: string;
  title: string;
  description: string;
}

export const KNOWN_AUTH_ERROR_CODES = [
  "OAuthAccountNotLinked",
  "AccessDenied",
  "OAuthCallbackError",
  "Configuration",
] as const;

export type KnownAuthErrorCode = (typeof KNOWN_AUTH_ERROR_CODES)[number];

const AUTH_ERROR_MAP: Record<
  KnownAuthErrorCode,
  Omit<AuthErrorInfo, "code">
> = {
  OAuthAccountNotLinked: {
    title: "Account already linked",
    description:
      "This email is already registered with another sign-in provider. Sign in with the provider you originally used.",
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
      "There is a server configuration issue with this sign-in provider. Please try again later.",
  },
};

export function getAuthErrorInfo(code?: string | null): AuthErrorInfo {
  const normalized = code?.trim() || "";
  if (normalized && normalized in AUTH_ERROR_MAP) {
    const key = normalized as KnownAuthErrorCode;
    return {
      code: key,
      ...AUTH_ERROR_MAP[key],
    };
  }

  return {
    code: normalized || "UnknownError",
    title: "Unable to sign in",
    description:
      "An unexpected authentication error occurred. Please try signing in again.",
  };
}
