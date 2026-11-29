import type { ChatMessage } from "@/types/chat";
import { MESSAGE_GROUP_WINDOW_MS } from "@/types/constants";

export type TransformedFeedItem =
  | {
      kind: "message";
      message: ChatMessage;
    }
  | {
      kind: "system-summary";
      id: string;
      label: string;
      timestamp: string;
      items: ChatMessage[];
    };

type ParsedSystemEvent =
  | { action: "join"; actor: string }
  | { action: "leave"; actor: string }
  | null;

const JOIN_RE = /^(.+?)\s+joined\s+#.+$/;
const LEAVE_RE = /^(.+?)\s+left\s+(?:#.+|the chat)$/;

function parseSystemEvent(content: string): ParsedSystemEvent {
  const trimmed = content.trim();
  const joinMatch = JOIN_RE.exec(trimmed);
  if (joinMatch) {
    return { action: "join", actor: joinMatch[1].trim() };
  }
  const leaveMatch = LEAVE_RE.exec(trimmed);
  if (leaveMatch) {
    return { action: "leave", actor: leaveMatch[1].trim() };
  }
  return null;
}

function getLocalDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Client-side transform to reduce system-message noise before grouping:
 * 1. Hides the current user's own "joined" system message.
 * 2. Collapses consecutive join + leave system messages for the same user within 5 minutes.
 * 3. Collapses runs of 3+ consecutive system messages on the same local day into an expandable summary pill.
 */
export function transformSystemMessages(
  messages: ChatMessage[],
  currentUsername?: string | null
): TransformedFeedItem[] {
  const normalizedCurrentUser = currentUsername?.trim() || "";

  // Pass 1: filter own join & collapse consecutive same-user join -> leave within 5 minutes
  const compacted: ChatMessage[] = [];

  for (const msg of messages) {
    if (msg.type !== "system") {
      compacted.push(msg);
      continue;
    }

    const parsed = parseSystemEvent(msg.content);

    // (a) Hide current user's own "joined" message
    if (
      parsed?.action === "join" &&
      normalizedCurrentUser &&
      parsed.actor === normalizedCurrentUser
    ) {
      continue;
    }

    // (b) Collapse consecutive join -> leave for the same user within 5 minutes on the same local day
    const prev = compacted[compacted.length - 1];
    if (prev && prev.type === "system" && parsed?.action === "leave") {
      const prevParsed = parseSystemEvent(prev.content);
      if (prevParsed?.action === "join" && prevParsed.actor === parsed.actor) {
        const prevMs = new Date(prev.timestamp).getTime();
        const currMs = new Date(msg.timestamp).getTime();
        const sameDay =
          getLocalDayKey(prev.timestamp) === getLocalDayKey(msg.timestamp);
        if (
          sameDay &&
          !Number.isNaN(prevMs) &&
          !Number.isNaN(currMs) &&
          currMs - prevMs >= 0 &&
          currMs - prevMs <= MESSAGE_GROUP_WINDOW_MS
        ) {
          compacted[compacted.length - 1] = {
            ...msg,
            id: `${prev.id}__${msg.id}`,
            content: `${parsed.actor} joined and left`,
          };
          continue;
        }
      }
    }

    compacted.push(msg);
  }

  // Pass 2: collapse runs of 3+ consecutive system messages on the same local day
  const output: TransformedFeedItem[] = [];
  let i = 0;

  while (i < compacted.length) {
    const current = compacted[i];
    if (current.type !== "system") {
      output.push({ kind: "message", message: current });
      i += 1;
      continue;
    }

    const dayKey = getLocalDayKey(current.timestamp);
    const run: ChatMessage[] = [current];
    let j = i + 1;

    while (
      j < compacted.length &&
      compacted[j].type === "system" &&
      getLocalDayKey(compacted[j].timestamp) === dayKey
    ) {
      run.push(compacted[j]);
      j += 1;
    }

    if (run.length >= 3) {
      output.push({
        kind: "system-summary",
        id: `sys-summary-${run[0].id}`,
        label: `${run.length} people joined or left`,
        timestamp: run[run.length - 1].timestamp,
        items: run,
      });
    } else {
      for (const item of run) {
        output.push({ kind: "message", message: item });
      }
    }

    i = j;
  }

  return output;
}
