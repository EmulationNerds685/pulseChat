import type { z } from "zod";
import type {
  createRoomSchema,
  deleteRoomSchema,
  editRoomSchema,
  joinRoomSchema,
  loadMoreHistorySchema,
  sendMessageSchema,
  updateProfileSchema,
} from "./schemas";

export type AvatarMode = "PHOTO" | "COLOR";

export interface AuthenticatedUser {
  id: string;
  username: string;
  avatarColor: string;
  avatarMode?: AvatarMode;
  email?: string | null;
  image?: string | null;
  lastRoomId?: string | null;
}

export interface ChatMessage {
  id: string;
  type: "message" | "system";
  sender: string;
  senderId?: string;
  userId?: string;
  avatarColor?: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  content: string;
  roomId: string;
  timestamp: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  ownerId: string | null;
  userCount: number;
}

export interface OnlineUser {
  id: string;
  userId: string;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
}

export interface TypingUser {
  id: string;
  username: string;
}

export type RoomCounts = Record<string, number>;

export interface UserRecord extends OnlineUser {
  roomId: string;
}

export interface RoomHistoryPayload {
  roomId: string;
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
}

export type LoadMoreHistoryPayload = z.input<typeof loadMoreHistorySchema>;

export interface LoadMoreHistoryAck {
  ok: boolean;
  messages?: ChatMessage[];
  hasMore?: boolean;
  nextCursor?: string | null;
  error?: string;
}

export type JoinRoomPayload = z.input<typeof joinRoomSchema>;

export interface JoinRoomAck {
  ok: boolean;
  user?: UserRecord;
  roomId?: string;
  error?: string;
}

export type CreateRoomPayload = z.input<typeof createRoomSchema>;

export interface CreateRoomAck {
  ok: boolean;
  room?: RoomSummary;
  error?: string;
}

export type EditRoomPayload = z.input<typeof editRoomSchema>;

export interface EditRoomAck {
  ok: boolean;
  room?: RoomSummary;
  error?: string;
}

export type DeleteRoomPayload = z.input<typeof deleteRoomSchema>;

export interface DeleteRoomAck {
  ok: boolean;
  roomId?: string;
  error?: string;
}

export type SendMessagePayload = z.input<typeof sendMessageSchema>;

export interface SendMessageAck {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}

export type UpdateProfilePayload = z.input<typeof updateProfileSchema>;

export type RateLimitedEvent =
  | "send_message"
  | "create_room"
  | "edit_room"
  | "delete_room"
  | "join_room"
  | "typing_start"
  | "load_more_history";

export interface RateLimitedPayload {
  event: RateLimitedEvent;
  retryAfterMs: number;
  message: string;
}

export interface ServerToClientEvents {
  rooms_list: (rooms: RoomSummary[]) => void;
  room_counts: (counts: RoomCounts) => void;
  room_history: (payload: RoomHistoryPayload) => void;
  new_message: (message: ChatMessage) => void;
  room_users: (users: OnlineUser[]) => void;
  typing_update: (users: TypingUser[]) => void;
  room_deleted: (payload: { roomId: string }) => void;
  rate_limited: (payload: RateLimitedPayload) => void;
}

export interface ClientToServerEvents {
  join_room: (
    payload: JoinRoomPayload,
    ack?: (res: JoinRoomAck) => void
  ) => void;
  create_room: (
    payload: CreateRoomPayload,
    ack?: (res: CreateRoomAck) => void
  ) => void;
  edit_room: (
    payload: EditRoomPayload,
    ack?: (res: EditRoomAck) => void
  ) => void;
  delete_room: (
    payload: DeleteRoomPayload,
    ack?: (res: DeleteRoomAck) => void
  ) => void;
  send_message: (
    payload: SendMessagePayload,
    ack?: (res: SendMessageAck) => void
  ) => void;
  load_more_history: (
    payload: LoadMoreHistoryPayload,
    ack?: (res: LoadMoreHistoryAck) => void
  ) => void;
  typing_start: () => void;
  typing_stop: () => void;
}

export interface SocketData {
  user: AuthenticatedUser;
}
