const DEV_DEFAULT_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

export interface ResolveCorsOptions {
  allowedOriginsEnv?: string;
  isProduction: boolean;
}

export function resolveCorsOrigin({
  allowedOriginsEnv,
  isProduction,
}: ResolveCorsOptions): string[] | false {
  const parsed = (allowedOriginsEnv ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (parsed.length > 0) {
    return parsed;
  }

  if (isProduction) {
    return false;
  }

  return DEV_DEFAULT_ORIGINS;
}
