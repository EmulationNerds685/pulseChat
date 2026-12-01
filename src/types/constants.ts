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

export const ALLOWED_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number];

export const IMAGE_MIME_TO_EXT: Record<AllowedImageMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;
export const DAILY_UPLOAD_QUOTA_BYTES = 50 * 1024 * 1024; // 50 MB / 24h
export const MAX_IMAGE_DIMENSION = 8000;
export const UPLOAD_PRESIGN_TTL_SECONDS = 300; // 5 minutes
export const PENDING_ATTACHMENT_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour
export const ATTACHMENT_CLEANUP_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
export const ALLOWED_THUMBNAIL_WIDTHS = [320, 640, 1280] as const;
export const DEFAULT_THUMBNAIL_WIDTH = 640;
export const ATTACHMENT_STREAM_TIMEOUT_MS = 10_000;
export const ATTACHMENT_STREAM_MAX_BYTES =
  MAX_ATTACHMENT_SIZE_BYTES + 64 * 1024; // 5 MB + 64 KB margin
export const DM_SEARCH_MIN_LENGTH = 2;
export const DM_SEARCH_MAX_LENGTH = 30;
export const DM_SEARCH_LIMIT = 8;
export const DM_SEARCH_DEBOUNCE_MS = 250;
