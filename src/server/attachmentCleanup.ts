import { randomUUID } from "node:crypto";
import type Redis from "ioredis";
import {
  ATTACHMENT_CLEANUP_INTERVAL_MS,
  PENDING_ATTACHMENT_MAX_AGE_MS,
} from "../types/constants";
import type { StorageProvider } from "./storage";
import type { ChatStateStore } from "./state";

const CLEANUP_LOCK_KEY = "pulsechat:lock:attachment-cleanup";
const CLEANUP_LOCK_TTL_MS = 60_000;

export interface CleanupRunResult {
  skipped: boolean;
  expiredPendingCleaned: number;
  deletedPurged: number;
  errors: number;
}

/**
 * Removes remote objects for PENDING attachments older than maxAgeMs and any
 * DELETED attachments still awaiting object purge, then cleans up DB rows.
 * Safe to retry and safe across multiple instances when Redis is provided.
 */
export async function runAttachmentCleanup(options: {
  store: ChatStateStore;
  storage: Pick<StorageProvider, "delete">;
  redis?: Redis | null;
  pendingMaxAgeMs?: number;
  now?: number;
}): Promise<CleanupRunResult> {
  const {
    store,
    storage,
    redis = null,
    pendingMaxAgeMs = PENDING_ATTACHMENT_MAX_AGE_MS,
    now = Date.now(),
  } = options;

  let lockToken: string | null = null;
  if (redis) {
    lockToken = randomUUID();
    const acquired = await redis.set(
      CLEANUP_LOCK_KEY,
      lockToken,
      "PX",
      CLEANUP_LOCK_TTL_MS,
      "NX"
    );
    if (acquired !== "OK") {
      return {
        skipped: true,
        expiredPendingCleaned: 0,
        deletedPurged: 0,
        errors: 0,
      };
    }
  }

  let expiredPendingCleaned = 0;
  let deletedPurged = 0;
  let errors = 0;

  try {
    const cutoff = new Date(now - pendingMaxAgeMs);
    const stalePending = await store.listStalePendingAttachments(cutoff, 100);

    for (const att of stalePending) {
      try {
        await storage.delete(att.key);
        await store.purgeAttachmentRecord(att.id);
        expiredPendingCleaned += 1;
      } catch (err) {
        errors += 1;
        console.error(`> Failed to clean up stale pending attachment ${att.id}:`, err);
      }
    }

    const deletedRows = await store.listDeletedAttachments(100);
    for (const att of deletedRows) {
      try {
        await storage.delete(att.key);
        await store.purgeAttachmentRecord(att.id);
        deletedPurged += 1;
      } catch (err) {
        errors += 1;
        console.error(`> Failed to purge deleted attachment ${att.id}:`, err);
      }
    }
  } finally {
    if (redis && lockToken) {
      // Only release lock if we still hold it
      try {
        const current = await redis.get(CLEANUP_LOCK_KEY);
        if (current === lockToken) {
          await redis.del(CLEANUP_LOCK_KEY);
        }
      } catch {
        // Ignore lock release errors; TTL will expire naturally
      }
    }
  }

  return {
    skipped: false,
    expiredPendingCleaned,
    deletedPurged,
    errors,
  };
}

export function startAttachmentCleanupTimer(options: {
  store: ChatStateStore;
  storage: Pick<StorageProvider, "delete">;
  redis?: Redis | null;
  intervalMs?: number;
}): () => void {
  const intervalMs = options.intervalMs ?? ATTACHMENT_CLEANUP_INTERVAL_MS;
  let running = false;

  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void runAttachmentCleanup({
      store: options.store,
      storage: options.storage,
      redis: options.redis,
    })
      .catch((err) => {
        console.error("> Attachment cleanup job failed:", err);
      })
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref();

  return () => {
    clearInterval(timer);
  };
}
