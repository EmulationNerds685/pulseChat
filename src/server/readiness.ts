export type CheckStatus = "ok" | "error" | "skipped";

export interface ReadinessResult {
  ok: boolean;
  status: "ready" | "not_ready";
  checks: {
    db: CheckStatus;
    redis: CheckStatus;
  };
}

async function runWithTimeout(
  fn: () => Promise<boolean>,
  timeoutMs: number
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      fn(),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
        timer.unref();
      }),
    ]);
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function checkReadiness({
  checkDb,
  checkRedis,
  timeoutMs = 3000,
}: {
  checkDb?: () => Promise<boolean>;
  checkRedis?: () => Promise<boolean>;
  timeoutMs?: number;
}): Promise<ReadinessResult> {
  const [db, redis]: [CheckStatus, CheckStatus] = await Promise.all([
    checkDb
      ? runWithTimeout(checkDb, timeoutMs).then((ok) => (ok ? "ok" : "error"))
      : Promise.resolve("skipped" as const),
    checkRedis
      ? runWithTimeout(checkRedis, timeoutMs).then((ok) =>
          ok ? "ok" : "error"
        )
      : Promise.resolve("skipped" as const),
  ]);

  const ok = db !== "error" && redis !== "error";
  return {
    ok,
    status: ok ? "ready" : "not_ready",
    checks: { db, redis },
  };
}
