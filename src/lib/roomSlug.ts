import { MAX_ROOM_NAME_LENGTH } from "../types/constants";

/**
 * Normalizes a room name into the URL-safe slug used as room ID on both client and server.
 */
export function slugifyRoomName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_ ]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, MAX_ROOM_NAME_LENGTH);
}
