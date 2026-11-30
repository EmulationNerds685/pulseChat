export const MAX_USERNAME_LENGTH = 24;
export const MAX_ROOM_NAME_LENGTH = 24;
export const MAX_ROOM_DESCRIPTION_LENGTH = 80;
export const MAX_MESSAGE_LENGTH = 2000;

export const TYPING_TIMEOUT_MS = 1500;
export const SCROLL_TOP_LOAD_THRESHOLD_PX = 80;
export const SCROLL_BOTTOM_STICKY_THRESHOLD_PX = 120;
export const COMPOSER_MAX_HEIGHT_PX = 192;
export const COMPOSER_COUNTER_THRESHOLD = 0.9;
export const MESSAGE_GROUP_WINDOW_MS = 5 * 60 * 1000;
export const MESSAGE_COLLAPSE_LENGTH = 1200;
export const PROFILE_RECONNECT_DELAY_MS = 100;
export const PRESENCE_TTL_SECONDS = 90;
export const TYPING_TTL_SECONDS = 5;
export const PRESENCE_HEARTBEAT_INTERVAL_MS = 30_000;
export const MAX_MENTIONS_PER_MESSAGE = 10;
export const MAX_ROOM_MEMBERS_QUERY_LIMIT = 8;
export const MARK_READ_THROTTLE_MS = 2000;
export const SEND_ACK_TIMEOUT_MS = 10_000;
export const ALLOWED_REACTION_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🎉",
  "😮",
  "😢",
  "🙏",
  "👀",
] as const;
export const MAX_DISTINCT_REACTIONS_PER_MESSAGE = 10;
export const REPLY_SNIPPET_MAX_LENGTH = 100;
