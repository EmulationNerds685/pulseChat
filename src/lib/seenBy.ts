import type { ChatMessage, RoomReadState } from "@/types/chat";

/**
 * Formats the "Seen by" status line for the current user's latest own message.
 * - 0 readers -> "Sent"
 * - 1 reader  -> "Seen by Maya"
 * - 2 readers -> "Seen by Maya and Alex"
 * - 3 readers -> "Seen by Maya, Alex, and Sam"
 * - 4..10     -> "Seen by Maya, Alex, Sam, and N others"
 * - >10       -> "Seen by N"
 */
export function formatSeenByText(readers: Pick<RoomReadState, "username">[]): string {
  const count = readers.length;
  if (count === 0) return "Sent";
  if (count === 1) return `Seen by ${readers[0].username}`;
  if (count === 2) {
    return `Seen by ${readers[0].username} and ${readers[1].username}`;
  }
  if (count === 3) {
    return `Seen by ${readers[0].username}, ${readers[1].username}, and ${readers[2].username}`;
  }
  if (count <= 10) {
    const rest = count - 3;
    return `Seen by ${readers[0].username}, ${readers[1].username}, ${readers[2].username}, and ${rest} ${rest === 1 ? "other" : "others"}`;
  }
  return `Seen by ${count}`;
}

/**
 * Returns other room members whose lastReadMessageId is at or after targetMessageId.
 */
export function getReadersForMessage(
  messages: ChatMessage[],
  targetMessageId: string,
  readStates: RoomReadState[],
  currentUserId: string
): RoomReadState[] {
  const indexById = new Map<string, number>();
  messages.forEach((m, i) => indexById.set(m.id, i));

  const targetIndex = indexById.get(targetMessageId);
  if (targetIndex === undefined) return [];

  return readStates.filter((state) => {
    if (state.userId === currentUserId) return false;
    const readerIndex = indexById.get(state.lastReadMessageId);
    return readerIndex !== undefined && readerIndex >= targetIndex;
  });
}

/**
 * Caps unread/mention badge counts at "99+" for display only.
 */
export function formatUnreadBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}
