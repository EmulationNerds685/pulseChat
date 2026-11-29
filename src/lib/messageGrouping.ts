import type { ChatMessage } from "@/types/chat";
import { MESSAGE_GROUP_WINDOW_MS } from "@/types/constants";
import type { TransformedFeedItem } from "./systemMessages";

export type FeedEntry =
  | {
    kind: "date";
    key: string;
    label: string;
  }
  | {
    kind: "system";
    message: ChatMessage;
  }
  | {
    kind: "system-summary";
    id: string;
    label: string;
    timestamp: string;
    items: ChatMessage[];
  }
  | {
    kind: "message";
    message: ChatMessage;
    isFirstInGroup: boolean;
    isLastInGroup: boolean;
  };

function getLocalDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getLocalMidnightMs(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
}

export function formatDateSeparator(
  date: Date,
  now: Date = new Date(),
  locale?: string
): string {
  const diffDays = Math.round(
    (getLocalMidnightMs(now) - getLocalMidnightMs(date)) / 86_400_000
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays >= 2 && diffDays <= 6) {
    return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(
    locale,
    sameYear
      ? { month: "short", day: "numeric" }
      : { month: "short", day: "numeric", year: "numeric" }
  ).format(date);
}

export function formatMessageTime(iso: string, locale?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatFullTimestamp(iso: string, locale?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getSenderGroupKey(msg: ChatMessage): string | null {
  if (msg.userId) return `u:${msg.userId}`;
  if (msg.senderId) return `s:${msg.senderId}`;
  return null;
}

export function groupTransformedMessages(
  items: TransformedFeedItem[],
  now: Date = new Date(),
  locale?: string
): FeedEntry[] {
  const entries: FeedEntry[] = [];
  let lastDayKey: string | null = null;
  let lastMessageEntry: Extract<FeedEntry, { kind: "message" }> | null = null;
  let lastSenderKey: string | null = null;
  let lastTimestampMs: number | null = null;

  for (const item of items) {
    const timestamp =
      item.kind === "system-summary" ? item.timestamp : item.message.timestamp;
    const date = new Date(timestamp);
    const hasValidDate = !Number.isNaN(date.getTime());
    const dayKey = hasValidDate ? getLocalDayKey(date) : null;

    if (dayKey && dayKey !== lastDayKey) {
      entries.push({
        kind: "date",
        key: `date-${dayKey}`,
        label: formatDateSeparator(date, now, locale),
      });
      lastDayKey = dayKey;
      lastMessageEntry = null;
      lastSenderKey = null;
      lastTimestampMs = null;
    }

    if (item.kind === "system-summary") {
      entries.push(item);
      lastMessageEntry = null;
      lastSenderKey = null;
      lastTimestampMs = null;
      continue;
    }

    const msg = item.message;

    if (msg.type === "system") {
      entries.push({ kind: "system", message: msg });
      lastMessageEntry = null;
      lastSenderKey = null;
      lastTimestampMs = null;
      continue;
    }

    const senderKey = getSenderGroupKey(msg);
    const timestampMs = hasValidDate ? date.getTime() : null;

    const canGroupWithPrevious =
      lastMessageEntry !== null &&
      senderKey !== null &&
      senderKey === lastSenderKey &&
      timestampMs !== null &&
      lastTimestampMs !== null &&
      timestampMs - lastTimestampMs >= 0 &&
      timestampMs - lastTimestampMs <= MESSAGE_GROUP_WINDOW_MS;

    if (canGroupWithPrevious && lastMessageEntry) {
      lastMessageEntry.isLastInGroup = false;
      const entry: Extract<FeedEntry, { kind: "message" }> = {
        kind: "message",
        message: msg,
        isFirstInGroup: false,
        isLastInGroup: true,
      };
      entries.push(entry);
      lastMessageEntry = entry;
      lastTimestampMs = timestampMs;
    } else {
      const entry: Extract<FeedEntry, { kind: "message" }> = {
        kind: "message",
        message: msg,
        isFirstInGroup: true,
        isLastInGroup: true,
      };
      entries.push(entry);
      lastMessageEntry = entry;
      lastSenderKey = senderKey;
      lastTimestampMs = timestampMs;
    }
  }

  return entries;
}

export function groupMessages(
  messages: ChatMessage[],
  now: Date = new Date(),
  locale?: string
): FeedEntry[] {
  return groupTransformedMessages(
    messages.map((message) => ({ kind: "message", message })),
    now,
    locale
  );
}
