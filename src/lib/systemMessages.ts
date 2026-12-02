import type { ChatMessage } from "@/types/chat";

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

export interface TransformSystemMessagesOptions {
  /**
   * Whether the active room is private.
   * Because a user's first-ever join of a room cannot be determined client-side
   * from ChatMessage alone, all join/leave system pills are hidden in public
   * rooms, and only non-self join pills are kept in private rooms (room switches
   * never display "left" in any room).
   */
  isPrivate?: boolean;
}

/**
 * Client-side transform to reduce system-message noise before grouping:
 * 1. Always hides "left" system messages (room switches must never display "left").
 * 2. In public rooms (`!isPrivate`), hides all join/leave system pills (since first-ever
 *    join cannot be determined client-side).
 * 3. In private rooms (`isPrivate === true`), hides the current user's own "joined"
 *    message and keeps other join pills.
 * 4. Collapses runs of 3+ consecutive remaining system messages on the same local day
 *    into an expandable summary pill.
 */
export function transformSystemMessages(
  messages: ChatMessage[],
  currentUsername?: string | null,
  options: TransformSystemMessagesOptions = {}
): TransformedFeedItem[] {
  const normalizedCurrentUser = currentUsername?.trim() || "";
  const isPrivate = Boolean(options.isPrivate);

  // Pass 1: filter join/leave system messages per room privacy rules
  const compacted: ChatMessage[] = [];

  for (const msg of messages) {
    if (msg.type !== "system") {
      compacted.push(msg);
      continue;
    }

    const parsed = parseSystemEvent(msg.content);

    // Never show "left" pills in any room (room switches must never display "left")
    if (parsed?.action === "leave") {
      continue;
    }

    // In public rooms, hide all join pills too (first-ever join cannot be determined client-side)
    if (parsed?.action === "join" && !isPrivate) {
      continue;
    }

    // In private rooms, hide current user's own "joined" message
    if (
      parsed?.action === "join" &&
      normalizedCurrentUser &&
      parsed.actor === normalizedCurrentUser
    ) {
      continue;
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
      const allJoins = run.every((item) => parseSystemEvent(item.content)?.action === "join");
      output.push({
        kind: "system-summary",
        id: `sys-summary-${run[0].id}`,
        label: allJoins
          ? `${run.length} people joined`
          : `${run.length} system updates`,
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
