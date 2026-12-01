import type { z } from "zod";
import type {
  confirmUploadSchema,
  createRoomSchema,
  deleteMessageSchema,
  deleteRoomSchema,
  editMessageSchema,
  editRoomSchema,
  hideDmSchema,
  joinRoomSchema,
  loadMoreHistorySchema,
  markAllReadSchema,
  markReadSchema,
  requestUploadSchema,
  roomMembersSchema,
  searchUsersSchema,
  sendMessageSchema,
  startDmSchema,
  toggleReactionSchema,
  updateProfileSchema,
} from "./schemas";

export type AvatarMode = "PHOTO" | "COLOR";
export type MessageDeliveryStatus = "sending" | "sent" | "failed";

export interface AuthenticatedUser {
  id: string;
  username: string;
  avatarColor: string;
  avatarMode?: AvatarMode;
  readReceipts?: boolean;
  email?: string | null;
  image?: string | null;
  lastRoomId?: string | null;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface MessageReplyPreview {
  id: string;
  senderName: string;
  snippet: string;
  deleted?: boolean;
}

export interface MessageAttachment {
  id: string;
  url: string;
  fileName: string;
  width: number | null;
  height: number | null;
  mime: string;
  size: number;
}

export interface ServerConfigPayload {
  uploadsEnabled: boolean;
}

export interface ChatMessage {
  id: string;
  type: "message" | "system";
  sender: string;
  senderId?: string;
  userId?: string;
  clientId?: string;
  avatarColor?: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  mentionedUserIds?: string[];
  deliveryStatus?: MessageDeliveryStatus;
  editedAt?: string | null;
  deletedAt?: string | null;
  replyToId?: string | null;
  replyTo?: MessageReplyPreview | null;
  reactions?: ReactionSummary[];
  attachments?: MessageAttachment[];
  content: string;
  roomId: string;
  timestamp: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  isDirect?: boolean;
  ownerId: string | null;
  userCount: number;
}

export interface DmUserSummary {
  id: string;
  name: string;
  image: string | null;
  avatarColor: string;
  avatarMode: AvatarMode;
}

export interface DmPeerSummary extends DmUserSummary {
  online: boolean;
}

export interface DmSummary {
  id: string;
  peer: DmPeerSummary;
  lastMessageAt: string | null;
  createdAt: string;
}

export interface UserPresencePayload {
  userId: string;
  online: boolean;
}

export interface OnlineUser {
  id: string;
  userId: string;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
}

export interface RoomMemberSummary {
  userId: string;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
}

export interface RoomUnreadCount {
  roomId: string;
  unread: number;
  mentions: number;
}

export interface UnreadUpdatePayload {
  roomId: string;
  unread?: number;
  mentions?: number;
  unreadDelta?: number;
  mentionDelta?: number;
}

export interface RoomReadState {
  userId: string;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  lastReadMessageId: string;
  readAt: string;
}

export interface ReadUpdatePayload {
  roomId: string;
  userId: string;
  username?: string;
  avatarColor?: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  lastReadMessageId: string;
  readAt: string;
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
  lastReadMessageId?: string | null;
  readStates?: RoomReadState[];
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
  clientId?: string;
  error?: string;
}

export type MarkReadPayload = z.input<typeof markReadSchema>;

export interface MarkReadAck {
  ok: boolean;
  error?: string;
}

export type MarkAllReadPayload = z.input<typeof markAllReadSchema>;

export interface MarkAllReadAck {
  ok: boolean;
  error?: string;
}

export type RoomMembersPayload = z.input<typeof roomMembersSchema>;

export interface RoomMembersAck {
  ok: boolean;
  members?: RoomMemberSummary[];
  error?: string;
}

export type EditMessagePayload = z.input<typeof editMessageSchema>;

export interface EditMessageAck {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}

export interface MessageUpdatedPayload {
  roomId: string;
  id: string;
  content: string;
  editedAt: string;
  mentionedUserIds: string[];
}

export type DeleteMessagePayload = z.input<typeof deleteMessageSchema>;

export interface DeleteMessageAck {
  ok: boolean;
  error?: string;
}

export interface MessageDeletedPayload {
  roomId: string;
  id: string;
  deletedAt: string;
  deletedBy: string;
}

export type ToggleReactionPayload = z.input<typeof toggleReactionSchema>;

export interface ToggleReactionAck {
  ok: boolean;
  count?: number;
  reacted?: boolean;
  error?: string;
}

export interface ReactionUpdatePayload {
  roomId: string;
  messageId: string;
  emoji: string;
  count: number;
  userIds: string[];
  actorUserId: string;
  reacted: boolean;
}

export type UploadInstruction =
  | {
      kind: "r2-put";
      uploadUrl: string;
      expiresAt: string;
    }
  | {
      kind: "cloudinary-post";
      uploadUrl: string;
      fields: {
        api_key: string;
        timestamp: string;
        signature: string;
        public_id: string;
        type: "authenticated";
        allowed_formats: string;
      };
      expiresAt: string;
    };

export type RequestUploadPayload = z.input<typeof requestUploadSchema>;

export interface RequestUploadAck {
  ok: boolean;
  attachmentId?: string;
  uploadUrl?: string;
  upload?: UploadInstruction;
  expiresAt?: string;
  error?: string;
}

export type ConfirmUploadPayload = z.input<typeof confirmUploadSchema>;

export interface ConfirmUploadAck {
  ok: boolean;
  attachment?: MessageAttachment;
  retryable?: boolean;
  error?: string;
}

export type StartDmPayload = z.input<typeof startDmSchema>;

export interface StartDmAck {
  ok: boolean;
  dm?: DmSummary;
  error?: string;
}

export type SearchUsersPayload = z.input<typeof searchUsersSchema>;

export interface SearchUsersAck {
  ok: boolean;
  users?: DmUserSummary[];
  error?: string;
}

export type HideDmPayload = z.input<typeof hideDmSchema>;

export interface HideDmAck {
  ok: boolean;
  error?: string;
}

export type UpdateProfilePayload = z.input<typeof updateProfileSchema>;

export type RateLimitedEvent =
  | "send_message"
  | "edit_message"
  | "delete_message"
  | "toggle_reaction"
  | "request_upload"
  | "confirm_upload"
  | "start_dm"
  | "search_users"
  | "hide_dm"
  | "create_room"
  | "edit_room"
  | "delete_room"
  | "join_room"
  | "typing_start"
  | "load_more_history"
  | "mark_read"
  | "mark_all_read"
  | "room_members";

export interface RateLimitedPayload {
  event: RateLimitedEvent;
  retryAfterMs: number;
  message: string;
}

export interface ServerToClientEvents {
  server_config: (payload: ServerConfigPayload) => void;
  rooms_list: (rooms: RoomSummary[]) => void;
  dm_list: (dms: DmSummary[]) => void;
  dm_updated: (dm: DmSummary) => void;
  user_presence: (payload: UserPresencePayload) => void;
  room_counts: (counts: RoomCounts) => void;
  room_history: (payload: RoomHistoryPayload) => void;
  new_message: (message: ChatMessage) => void;
  room_users: (users: OnlineUser[]) => void;
  typing_update: (users: TypingUser[]) => void;
  room_deleted: (payload: { roomId: string }) => void;
  rate_limited: (payload: RateLimitedPayload) => void;
  unread_counts: (counts: RoomUnreadCount[]) => void;
  unread_update: (payload: UnreadUpdatePayload) => void;
  read_update: (payload: ReadUpdatePayload) => void;
  message_updated: (payload: MessageUpdatedPayload) => void;
  message_deleted: (payload: MessageDeletedPayload) => void;
  reaction_update: (payload: ReactionUpdatePayload) => void;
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
  edit_message: (
    payload: EditMessagePayload,
    ack?: (res: EditMessageAck) => void
  ) => void;
  delete_message: (
    payload: DeleteMessagePayload,
    ack?: (res: DeleteMessageAck) => void
  ) => void;
  toggle_reaction: (
    payload: ToggleReactionPayload,
    ack?: (res: ToggleReactionAck) => void
  ) => void;
  request_upload: (
    payload: RequestUploadPayload,
    ack?: (res: RequestUploadAck) => void
  ) => void;
  confirm_upload: (
    payload: ConfirmUploadPayload,
    ack?: (res: ConfirmUploadAck) => void
  ) => void;
  start_dm: (
    payload: StartDmPayload,
    ack?: (res: StartDmAck) => void
  ) => void;
  search_users: (
    payload: SearchUsersPayload,
    ack?: (res: SearchUsersAck) => void
  ) => void;
  hide_dm: (
    payload: HideDmPayload,
    ack?: (res: HideDmAck) => void
  ) => void;
  load_more_history: (
    payload: LoadMoreHistoryPayload,
    ack?: (res: LoadMoreHistoryAck) => void
  ) => void;
  mark_read: (
    payload: MarkReadPayload,
    ack?: (res: MarkReadAck) => void
  ) => void;
  mark_all_read: (
    payload?: MarkAllReadPayload,
    ack?: (res: MarkAllReadAck) => void
  ) => void;
  room_members: (
    payload: RoomMembersPayload,
    ack?: (res: RoomMembersAck) => void
  ) => void;
  typing_start: () => void;
  typing_stop: () => void;
}

export interface SocketData {
  user: AuthenticatedUser;
}
