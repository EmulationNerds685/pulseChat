import { randomBytes } from "node:crypto";
import type {
  AuthenticatedUser,
  ChatMessage,
  DmSummary,
  DmUserSummary,
  MessageReplyPreview,
  OnlineUser,
  ReactionSummary,
  RoomCounts,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
  RoomUnreadCount,
  TypingUser,
  UserRecord,
} from "../types/chat";
import {
  MAX_DISTINCT_REACTIONS_PER_MESSAGE,
  REPLY_SNIPPET_MAX_LENGTH,
} from "../types/constants";
import { InMemoryPresenceStore, type ChatPresenceStore } from "./presence";

export function buildReplyPreview(target: {
  id: string;
  senderName: string;
  content: string;
  deletedAt?: string | Date | null;
}): MessageReplyPreview {
  const isDeleted = Boolean(target.deletedAt);
  const snippet = isDeleted
    ? ""
    : target.content.replace(/\s+/g, " ").trim().slice(0, REPLY_SNIPPET_MAX_LENGTH);
  return {
    id: target.id,
    senderName: target.senderName,
    snippet,
    ...(isDeleted ? { deleted: true } : {}),
  };
}

export function buildDmKey(userIdA: string, userIdB: string): string {
  return [userIdA, userIdB].sort().join(":");
}

export function buildDmSlug(): string {
  return `dm-${randomBytes(8).toString("hex")}`;
}

/**
 * Escapes SQL LIKE/ILIKE wildcards (%, _, \) so user search queries match literally.
 */
export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export interface RoomRecord {
  id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  isDirect?: boolean;
  dmKey?: string | null;
  ownerId: string | null;
  createdAt?: string;
  messages: ChatMessage[];
}

export interface RoomHistoryPage {
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface MarkReadResult {
  updated: boolean;
  lastReadMessageId: string;
  readAt: string;
}

export interface MessageLookupRecord {
  id: string;
  roomId: string;
  userId?: string;
  senderName: string;
  content: string;
  type: "message" | "system";
  deletedAt: string | null;
}

export type EditMessageResult =
  | { ok: true; roomId: string; message: ChatMessage }
  | { ok: false; error: string };

export type SoftDeleteMessageResult =
  | {
      ok: true;
      roomId: string;
      deletedAt: string;
      deletedAttachmentKeys: string[];
    }
  | { ok: false; error: string };

export type AttachmentStatus = "PENDING" | "READY" | "DELETED";

export interface StoredAttachmentRecord {
  id: string;
  messageId: string | null;
  uploaderId: string;
  roomId: string;
  key: string;
  fileName: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  status: AttachmentStatus;
  createdAt: string;
}

export type ValidateAttachmentsResult =
  | { ok: true; attachments: StoredAttachmentRecord[] }
  | { ok: false; error: string };

export type StartDmResult =
  | { ok: true; dm: DmSummary; created: boolean }
  | { ok: false; error: string };

export type ToggleReactionResult =
  | {
      ok: true;
      roomId: string;
      emoji: string;
      count: number;
      reacted: boolean;
      userIds: string[];
    }
  | { ok: false; error: string };

export interface ChatStateStore {
  registerUserProfile?(user: AuthenticatedUser): void;
  hasRoom(roomId: string): Promise<boolean>;
  getRoomMeta(roomId: string): Promise<Omit<RoomSummary, "userCount"> | null>;
  createRoom(room: {
    id: string;
    name: string;
    description: string;
    isPrivate?: boolean;
    ownerId?: string | null;
  }): Promise<RoomSummary>;
  updateRoom(
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ): Promise<RoomSummary | null>;
  deleteRoom(roomId: string): Promise<boolean>;
  addMember(roomId: string, userId: string, role?: string): Promise<void>;
  ensureMembership(roomId: string, userId: string, role?: string): Promise<void>;
  canAccessRoom(roomId: string, userId: string): Promise<boolean>;
  getRoomMemberUserIds(roomId: string): Promise<string[]>;
  searchRoomMembers(
    roomId: string,
    query: string,
    limit: number
  ): Promise<RoomMemberSummary[]>;
  getRoomsForUser(userId: string): Promise<RoomSummary[]>;
  getPublicRoomCounts(): Promise<RoomCounts>;
  pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage>;
  pushMessageWithIdempotency(
    roomId: string,
    msg: ChatMessage
  ): Promise<{ message: ChatMessage; created: boolean }>;
  getMessageById(messageId: string): Promise<MessageLookupRecord | null>;
  editMessage(
    messageId: string,
    editorUserId: string,
    content: string,
    mentionedUserIds: string[]
  ): Promise<EditMessageResult>;
  softDeleteMessage(
    messageId: string,
    actorUserId: string
  ): Promise<SoftDeleteMessageResult>;
  toggleReaction(
    messageId: string,
    userId: string,
    emoji: string
  ): Promise<ToggleReactionResult>;
  getRoomHistory(
    roomId: string,
    options?: {
      limit?: number;
      beforeId?: string;
      viewerUserId?: string;
      resolveAttachmentUrl?: (key: string) => string;
    }
  ): Promise<RoomHistoryPage>;

  createPendingAttachment(input: {
    uploaderId: string;
    roomId: string;
    key: string;
    fileName: string;
    mime: string;
    size: number;
  }): Promise<StoredAttachmentRecord>;
  getAttachmentById(attachmentId: string): Promise<StoredAttachmentRecord | null>;
  getUserUploadedBytesSince(userId: string, since: Date): Promise<number>;
  markAttachmentReady(
    attachmentId: string,
    verified: { mime: string; size: number; width: number; height: number }
  ): Promise<StoredAttachmentRecord | null>;
  markAttachmentDeleted(attachmentId: string): Promise<void>;
  validateAndPrepareAttachments(
    attachmentIds: string[],
    uploaderId: string,
    roomId: string
  ): Promise<ValidateAttachmentsResult>;
  attachToMessage(messageId: string, attachmentIds: string[]): Promise<void>;
  listStalePendingAttachments(
    olderThan: Date,
    limit: number
  ): Promise<Array<{ id: string; key: string }>>;
  listDeletedAttachments(
    limit: number
  ): Promise<Array<{ id: string; key: string }>>;
  purgeAttachmentRecord(attachmentId: string): Promise<void>;

  markReadForward(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<MarkReadResult | null>;
  markAllRoomsRead(userId: string): Promise<void>;
  getUnreadCountsForUser(userId: string): Promise<RoomUnreadCount[]>;
  getUserLastReadMessageId(
    roomId: string,
    userId: string
  ): Promise<string | null>;
  getRoomReadStates(
    roomId: string,
    requesterId: string,
    requesterReadReceipts: boolean
  ): Promise<RoomReadState[]>;

  // Direct Messages (1:1)
  startOrOpenDm(
    requesterId: string,
    targetUserId: string
  ): Promise<StartDmResult>;
  getDmsForUser(userId: string): Promise<DmSummary[]>;
  getDmSummaryForUser(
    roomId: string,
    viewerUserId: string
  ): Promise<DmSummary | null>;
  getDmPeerUserIds(userId: string): Promise<string[]>;
  hideDmForUser(roomId: string, userId: string): Promise<boolean>;
  unhideDmParticipants(roomId: string): Promise<void>;
  searchUsersForDm(
    requesterId: string,
    query: string,
    limit: number
  ): Promise<DmUserSummary[]>;

  setUserLastRoom(userId: string, roomId: string): Promise<void>;
  getUserLastRoom(userId: string): Promise<string | null>;

  getUser(socketId: string): Promise<UserRecord | undefined>;
  setUser(user: UserRecord): Promise<void>;
  deleteUser(socketId: string): Promise<void>;
  refreshUserPresence(socketId: string): Promise<void>;
  getUsersInRoom(roomId: string): Promise<OnlineUser[]>;
  getUserSocketCount(userId: string): Promise<number>;
  isUserOnline(userId: string): Promise<boolean>;

  setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean>;
  clearTyping(roomId: string, socketId: string): Promise<boolean>;
  getTypingUsers(roomId: string): Promise<TypingUser[]>;
}

export const HISTORY_PAGE_SIZE = 50;

export const DEFAULT_ROOMS: ReadonlyArray<{
  id: string;
  name: string;
  description: string;
}> = [
  {
    id: "general",
    name: "general",
    description: "Main lobby for everyone",
  },
  {
    id: "tech",
    name: "tech",
    description: "WebSockets, Next.js, and code talk",
  },
  {
    id: "design",
    name: "design",
    description: "UI, UX, and visual craft",
  },
  {
    id: "random",
    name: "random",
    description: "Off-topic banter and quick thoughts",
  },
];

interface InMemoryMembership {
  role: string;
  lastReadAt: Date;
  lastReadMessageId: string | null;
  hiddenAt: Date | null;
}

export class InMemoryChatStateStore implements ChatStateStore {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly memberships = new Map<
    string,
    Map<string, InMemoryMembership>
  >();
  private readonly userProfiles = new Map<string, AuthenticatedUser>();
  private readonly messagesByClientKey = new Map<string, ChatMessage>();
  // messageId -> Map<emoji, Set<userId>>
  private readonly reactionsByMessage = new Map<
    string,
    Map<string, Set<string>>
  >();
  private readonly attachments = new Map<string, StoredAttachmentRecord>();
  private attachmentSeq = 0;
  private readonly lastRoomByUser = new Map<string, string>();
  private readonly presence: ChatPresenceStore;

  constructor(presence: ChatPresenceStore = new InMemoryPresenceStore()) {
    this.presence = presence;
    for (const r of DEFAULT_ROOMS) {
      this.rooms.set(r.id, {
        ...r,
        isPrivate: false,
        ownerId: null,
        messages: [],
      });
    }
  }

  registerUserProfile(user: AuthenticatedUser): void {
    this.userProfiles.set(user.id, { ...user });
  }

  async hasRoom(roomId: string): Promise<boolean> {
    return this.rooms.has(roomId);
  }

  async getRoomMeta(
    roomId: string
  ): Promise<Omit<RoomSummary, "userCount"> | null> {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return {
      id: room.id,
      name: room.name,
      description: room.description,
      isPrivate: room.isPrivate,
      isDirect: Boolean(room.isDirect),
      ownerId: room.ownerId,
    };
  }

  async createRoom(room: {
    id: string;
    name: string;
    description: string;
    isPrivate?: boolean;
    ownerId?: string | null;
  }): Promise<RoomSummary> {
    const isPrivate = Boolean(room.isPrivate);
    const ownerId = room.ownerId ?? null;
    const newRoom: RoomRecord = {
      id: room.id,
      name: room.name,
      description: room.description,
      isPrivate,
      ownerId,
      messages: [],
    };
    this.rooms.set(room.id, newRoom);
    if (ownerId) {
      await this.addMember(room.id, ownerId, "owner");
    }
    return {
      id: newRoom.id,
      name: newRoom.name,
      description: newRoom.description,
      isPrivate: newRoom.isPrivate,
      ownerId: newRoom.ownerId,
      userCount: 0,
    };
  }

  async updateRoom(
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ): Promise<RoomSummary | null> {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (updates.name !== undefined) room.name = updates.name;
    if (updates.description !== undefined)
      room.description = updates.description;
    if (updates.isPrivate !== undefined) room.isPrivate = updates.isPrivate;
    return {
      id: room.id,
      name: room.name,
      description: room.description,
      isPrivate: room.isPrivate,
      ownerId: room.ownerId,
      userCount: await this.presence.getRoomUserCount(room.id),
    };
  }

  async deleteRoom(roomId: string): Promise<boolean> {
    this.memberships.delete(roomId);
    await this.presence.clearRoomTyping(roomId);
    return this.rooms.delete(roomId);
  }

  async addMember(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    const room = this.rooms.get(roomId);
    if (room?.isDirect) return;
    let map = this.memberships.get(roomId);
    if (!map) {
      map = new Map<string, InMemoryMembership>();
      this.memberships.set(roomId, map);
    }
    const existing = map.get(userId);
    if (existing) {
      existing.role = role;
    } else {
      map.set(userId, {
        role,
        lastReadAt: new Date(),
        lastReadMessageId: null,
        hiddenAt: null,
      });
    }
  }

  async ensureMembership(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    const room = this.rooms.get(roomId);
    if (room?.isDirect) return;
    let map = this.memberships.get(roomId);
    if (!map) {
      map = new Map<string, InMemoryMembership>();
      this.memberships.set(roomId, map);
    }
    if (!map.has(userId)) {
      map.set(userId, {
        role,
        lastReadAt: new Date(),
        lastReadMessageId: null,
        hiddenAt: null,
      });
    }
  }

  async canAccessRoom(roomId: string, userId: string): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (room.isDirect) {
      return this.memberships.get(roomId)?.has(userId) ?? false;
    }
    if (!room.isPrivate) return true;
    if (room.ownerId === userId) return true;
    return this.memberships.get(roomId)?.has(userId) ?? false;
  }

  async getRoomMemberUserIds(roomId: string): Promise<string[]> {
    const map = this.memberships.get(roomId);
    return map ? Array.from(map.keys()) : [];
  }

  async searchRoomMembers(
    roomId: string,
    query: string,
    limit: number
  ): Promise<RoomMemberSummary[]> {
    const room = this.rooms.get(roomId);
    if (!room) return [];

    const prefix = query.trim().toLowerCase();
    const memberIds = room.isPrivate
      ? Array.from(this.memberships.get(roomId)?.keys() ?? [])
      : Array.from(
          new Set([
            ...Array.from(this.memberships.get(roomId)?.keys() ?? []),
            ...Array.from(this.userProfiles.keys()),
          ])
        );

    const results: RoomMemberSummary[] = [];
    for (const userId of memberIds) {
      const profile = this.userProfiles.get(userId);
      if (!profile) continue;
      if (prefix && !profile.username.toLowerCase().startsWith(prefix)) {
        continue;
      }
      results.push({
        userId: profile.id,
        username: profile.username,
        avatarColor: profile.avatarColor,
        avatarImage: profile.image ?? null,
        avatarMode: profile.avatarMode ?? "PHOTO",
      });
      if (results.length >= limit) break;
    }

    return results;
  }

  getUsersInRoom(roomId: string): Promise<OnlineUser[]> {
    return this.presence.getUsersInRoom(roomId);
  }

  async getRoomsForUser(userId: string): Promise<RoomSummary[]> {
    const summary: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.isDirect) continue;
      if (await this.canAccessRoom(room.id, userId)) {
        summary.push({
          id: room.id,
          name: room.name,
          description: room.description,
          isPrivate: room.isPrivate,
          isDirect: false,
          ownerId: room.ownerId,
          userCount: await this.presence.getRoomUserCount(room.id),
        });
      }
    }
    return summary;
  }

  async getPublicRoomCounts(): Promise<RoomCounts> {
    const counts: RoomCounts = {};
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && !room.isDirect) {
        counts[room.id] = await this.presence.getRoomUserCount(room.id);
      }
    }
    return counts;
  }

  async pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage> {
    const { message } = await this.pushMessageWithIdempotency(roomId, msg);
    return message;
  }

  async pushMessageWithIdempotency(
    roomId: string,
    msg: ChatMessage
  ): Promise<{ message: ChatMessage; created: boolean }> {
    const room = this.rooms.get(roomId);
    if (!room) return { message: msg, created: false };

    if (msg.userId && msg.clientId) {
      const clientKey = `${msg.userId}:${msg.clientId}`;
      const existing = this.messagesByClientKey.get(clientKey);
      if (existing) {
        return { message: existing, created: false };
      }
      room.messages.push(msg);
      this.messagesByClientKey.set(clientKey, msg);
      return { message: msg, created: true };
    }

    room.messages.push(msg);
    return { message: msg, created: true };
  }

  private findMessageInRooms(
    messageId: string
  ): { room: RoomRecord; message: ChatMessage; index: number } | null {
    for (const room of this.rooms.values()) {
      const index = room.messages.findIndex((m) => m.id === messageId);
      if (index !== -1) {
        return { room, message: room.messages[index], index };
      }
    }
    return null;
  }

  private getAggregatedReactions(
    messageId: string,
    viewerUserId?: string
  ): ReactionSummary[] {
    const emojiMap = this.reactionsByMessage.get(messageId);
    if (!emojiMap || emojiMap.size === 0) return [];
    const summaries: ReactionSummary[] = [];
    for (const [emoji, users] of emojiMap.entries()) {
      if (users.size > 0) {
        summaries.push({
          emoji,
          count: users.size,
          reactedByMe: Boolean(viewerUserId && users.has(viewerUserId)),
        });
      }
    }
    return summaries;
  }

  private serializeMessage(
    room: RoomRecord,
    msg: ChatMessage,
    viewerUserId?: string,
    resolveAttachmentUrl?: (key: string) => string
  ): ChatMessage {
    let replyTo: MessageReplyPreview | null | undefined = msg.replyTo;
    if (msg.replyToId) {
      const target = room.messages.find((m) => m.id === msg.replyToId);
      if (target) {
        replyTo = buildReplyPreview({
          id: target.id,
          senderName: target.sender,
          content: target.content,
          deletedAt: target.deletedAt,
        });
      }
    }
    const isDeleted = Boolean(msg.deletedAt);
    const linkedAttachments = isDeleted
      ? []
      : Array.from(this.attachments.values())
          .filter((a) => a.messageId === msg.id && a.status === "READY")
          .map((a) => ({
            id: a.id,
            url: resolveAttachmentUrl
              ? resolveAttachmentUrl(a.key)
              : `/api/attachments/${a.id}`,
            fileName: a.fileName,
            width: a.width,
            height: a.height,
            mime: a.mime,
            size: a.size,
          }));

    return {
      ...msg,
      content: isDeleted ? "" : msg.content,
      mentionedUserIds: isDeleted ? [] : (msg.mentionedUserIds ?? []),
      replyTo: replyTo ?? null,
      reactions: isDeleted
        ? []
        : this.getAggregatedReactions(msg.id, viewerUserId),
      attachments:
        linkedAttachments.length > 0
          ? linkedAttachments
          : isDeleted
            ? []
            : (msg.attachments ?? []),
    };
  }

  async getMessageById(messageId: string): Promise<MessageLookupRecord | null> {
    const found = this.findMessageInRooms(messageId);
    if (!found) return null;
    const { room, message } = found;
    return {
      id: message.id,
      roomId: room.id,
      userId: message.userId,
      senderName: message.sender,
      content: message.deletedAt ? "" : message.content,
      type: message.type,
      deletedAt: message.deletedAt ?? null,
    };
  }

  async editMessage(
    messageId: string,
    editorUserId: string,
    content: string,
    mentionedUserIds: string[]
  ): Promise<EditMessageResult> {
    const found = this.findMessageInRooms(messageId);
    if (!found) return { ok: false, error: "Message not found." };
    const { room, message } = found;
    if (message.type !== "message") {
      return { ok: false, error: "System messages cannot be edited." };
    }
    if (message.deletedAt) {
      return { ok: false, error: "Deleted messages cannot be edited." };
    }
    if (message.userId !== editorUserId) {
      return { ok: false, error: "Forbidden: only the author can edit this message." };
    }

    message.content = content;
    message.editedAt = new Date().toISOString();
    message.mentionedUserIds = mentionedUserIds;

    return {
      ok: true,
      roomId: room.id,
      message: this.serializeMessage(room, message, editorUserId),
    };
  }

  async softDeleteMessage(
    messageId: string,
    actorUserId: string
  ): Promise<SoftDeleteMessageResult> {
    const found = this.findMessageInRooms(messageId);
    if (!found) return { ok: false, error: "Message not found." };
    const { room, message } = found;
    if (message.type !== "message") {
      return { ok: false, error: "System messages cannot be deleted." };
    }

    const isAuthor = message.userId === actorUserId;
    const isRoomOwner = Boolean(room.ownerId && room.ownerId === actorUserId);
    if (!isAuthor && !isRoomOwner) {
      return {
        ok: false,
        error: "Forbidden: only the author or room owner can delete this message.",
      };
    }

    const deletedAt = message.deletedAt ?? new Date().toISOString();
    message.deletedAt = deletedAt;
    message.content = "";
    message.mentionedUserIds = [];
    message.attachments = [];
    this.reactionsByMessage.delete(messageId);

    const deletedAttachmentKeys: string[] = [];
    for (const att of this.attachments.values()) {
      if (att.messageId === messageId && att.status !== "DELETED") {
        att.status = "DELETED";
        att.messageId = null;
        deletedAttachmentKeys.push(att.key);
      }
    }

    return { ok: true, roomId: room.id, deletedAt, deletedAttachmentKeys };
  }

  async toggleReaction(
    messageId: string,
    userId: string,
    emoji: string
  ): Promise<ToggleReactionResult> {
    const found = this.findMessageInRooms(messageId);
    if (!found) return { ok: false, error: "Message not found." };
    const { room, message } = found;
    if (message.type !== "message" || message.deletedAt) {
      return { ok: false, error: "Cannot react to this message." };
    }

    let emojiMap = this.reactionsByMessage.get(messageId);
    if (!emojiMap) {
      emojiMap = new Map<string, Set<string>>();
      this.reactionsByMessage.set(messageId, emojiMap);
    }

    let users = emojiMap.get(emoji);
    if (!users) {
      const distinctActive = Array.from(emojiMap.values()).filter(
        (s) => s.size > 0
      ).length;
      if (distinctActive >= MAX_DISTINCT_REACTIONS_PER_MESSAGE) {
        return {
          ok: false,
          error: `At most ${MAX_DISTINCT_REACTIONS_PER_MESSAGE} distinct reactions are allowed per message.`,
        };
      }
      users = new Set<string>();
      emojiMap.set(emoji, users);
    }

    let reacted: boolean;
    if (users.has(userId)) {
      users.delete(userId);
      reacted = false;
      if (users.size === 0) emojiMap.delete(emoji);
    } else {
      users.add(userId);
      reacted = true;
    }

    return {
      ok: true,
      roomId: room.id,
      emoji,
      count: users.size,
      reacted,
      userIds: Array.from(users).slice(0, 5),
    };
  }

  async getRoomHistory(
    roomId: string,
    options: {
      limit?: number;
      beforeId?: string;
      viewerUserId?: string;
      resolveAttachmentUrl?: (key: string) => string;
    } = {}
  ): Promise<RoomHistoryPage> {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { messages: [], hasMore: false, nextCursor: null };
    }

    const limit = Math.min(
      Math.max(1, options.limit ?? HISTORY_PAGE_SIZE),
      HISTORY_PAGE_SIZE
    );
    const all = room.messages;

    let endIndex = all.length;
    if (options.beforeId) {
      const cursorIndex = all.findIndex((m) => m.id === options.beforeId);
      if (cursorIndex === -1) {
        return { messages: [], hasMore: false, nextCursor: null };
      }
      endIndex = cursorIndex;
    }

    const startIndex = Math.max(0, endIndex - limit);
    const rawSlice = all.slice(startIndex, endIndex);
    const messages = rawSlice.map((m) =>
      this.serializeMessage(
        room,
        m,
        options.viewerUserId,
        options.resolveAttachmentUrl
      )
    );
    const hasMore = startIndex > 0;
    const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;

    return { messages, hasMore, nextCursor };
  }

  async createPendingAttachment(input: {
    uploaderId: string;
    roomId: string;
    key: string;
    fileName: string;
    mime: string;
    size: number;
  }): Promise<StoredAttachmentRecord> {
    this.attachmentSeq += 1;
    const record: StoredAttachmentRecord = {
      id: `att-${Date.now()}-${this.attachmentSeq}`,
      messageId: null,
      uploaderId: input.uploaderId,
      roomId: input.roomId,
      key: input.key,
      fileName: input.fileName,
      mime: input.mime,
      size: input.size,
      width: null,
      height: null,
      status: "PENDING",
      createdAt: new Date().toISOString(),
    };
    this.attachments.set(record.id, record);
    return { ...record };
  }

  async getAttachmentById(
    attachmentId: string
  ): Promise<StoredAttachmentRecord | null> {
    const rec = this.attachments.get(attachmentId);
    return rec ? { ...rec } : null;
  }

  async getUserUploadedBytesSince(
    userId: string,
    since: Date
  ): Promise<number> {
    const sinceMs = since.getTime();
    let total = 0;
    for (const att of this.attachments.values()) {
      if (
        att.uploaderId === userId &&
        att.status !== "DELETED" &&
        new Date(att.createdAt).getTime() >= sinceMs
      ) {
        total += att.size;
      }
    }
    return total;
  }

  async markAttachmentReady(
    attachmentId: string,
    verified: { mime: string; size: number; width: number; height: number }
  ): Promise<StoredAttachmentRecord | null> {
    const rec = this.attachments.get(attachmentId);
    if (!rec || rec.status !== "PENDING") return null;
    rec.status = "READY";
    rec.mime = verified.mime;
    rec.size = verified.size;
    rec.width = verified.width;
    rec.height = verified.height;
    return { ...rec };
  }

  async markAttachmentDeleted(attachmentId: string): Promise<void> {
    const rec = this.attachments.get(attachmentId);
    if (rec) {
      rec.status = "DELETED";
      rec.messageId = null;
    }
  }

  async validateAndPrepareAttachments(
    attachmentIds: string[],
    uploaderId: string,
    roomId: string
  ): Promise<ValidateAttachmentsResult> {
    const seen = new Set<string>();
    const valid: StoredAttachmentRecord[] = [];
    for (const id of attachmentIds) {
      if (seen.has(id)) {
        return { ok: false, error: "Duplicate attachment ID." };
      }
      seen.add(id);
      const rec = this.attachments.get(id);
      if (!rec) {
        return { ok: false, error: "Attachment not found." };
      }
      if (rec.uploaderId !== uploaderId) {
        return {
          ok: false,
          error: "Forbidden: attachment belongs to another user.",
        };
      }
      if (rec.roomId !== roomId) {
        return {
          ok: false,
          error: "Attachment belongs to a different room.",
        };
      }
      if (rec.status !== "READY") {
        return { ok: false, error: "Attachment is not ready." };
      }
      if (rec.messageId !== null) {
        return {
          ok: false,
          error: "Attachment is already linked to another message.",
        };
      }
      valid.push({ ...rec });
    }
    return { ok: true, attachments: valid };
  }

  async attachToMessage(
    messageId: string,
    attachmentIds: string[]
  ): Promise<void> {
    for (const id of attachmentIds) {
      const rec = this.attachments.get(id);
      if (rec && rec.status === "READY" && rec.messageId === null) {
        rec.messageId = messageId;
      }
    }
  }

  async listStalePendingAttachments(
    olderThan: Date,
    limit: number
  ): Promise<Array<{ id: string; key: string }>> {
    const cutoff = olderThan.getTime();
    const results: Array<{ id: string; key: string }> = [];
    for (const att of this.attachments.values()) {
      if (
        att.status === "PENDING" &&
        new Date(att.createdAt).getTime() < cutoff
      ) {
        results.push({ id: att.id, key: att.key });
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  async listDeletedAttachments(
    limit: number
  ): Promise<Array<{ id: string; key: string }>> {
    const results: Array<{ id: string; key: string }> = [];
    for (const att of this.attachments.values()) {
      if (att.status === "DELETED") {
        results.push({ id: att.id, key: att.key });
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  async purgeAttachmentRecord(attachmentId: string): Promise<void> {
    this.attachments.delete(attachmentId);
  }

  async markReadForward(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<MarkReadResult | null> {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    const targetIndex = room.messages.findIndex((m) => m.id === messageId);
    if (targetIndex === -1) return null;
    const targetMsg = room.messages[targetIndex];
    const targetDate = new Date(targetMsg.timestamp);

    await this.ensureMembership(roomId, userId, "member");
    const membership = this.memberships.get(roomId)!.get(userId)!;

    if (membership.lastReadMessageId) {
      const currentIndex = room.messages.findIndex(
        (m) => m.id === membership.lastReadMessageId
      );
      if (currentIndex !== -1 && targetIndex <= currentIndex) {
        return {
          updated: false,
          lastReadMessageId: membership.lastReadMessageId,
          readAt: membership.lastReadAt.toISOString(),
        };
      }
    }

    const now = new Date();
    const nextReadAt =
      targetDate.getTime() > now.getTime() ? targetDate : now;
    membership.lastReadMessageId = targetMsg.id;
    membership.lastReadAt =
      nextReadAt.getTime() > membership.lastReadAt.getTime()
        ? nextReadAt
        : membership.lastReadAt;

    return {
      updated: true,
      lastReadMessageId: membership.lastReadMessageId,
      readAt: membership.lastReadAt.toISOString(),
    };
  }

  async markAllRoomsRead(userId: string): Promise<void> {
    const now = new Date();
    for (const [roomId, map] of this.memberships.entries()) {
      const membership = map.get(userId);
      if (!membership) continue;
      const room = this.rooms.get(roomId);
      const latest = room?.messages[room.messages.length - 1];
      if (latest) {
        membership.lastReadMessageId = latest.id;
      }
      membership.lastReadAt = now;
    }
  }

  async getUnreadCountsForUser(userId: string): Promise<RoomUnreadCount[]> {
    const counts: RoomUnreadCount[] = [];

    for (const [roomId, map] of this.memberships.entries()) {
      const membership = map.get(userId);
      if (!membership) continue;
      const room = this.rooms.get(roomId);
      if (!room) continue;
      if (room.isDirect && membership.hiddenAt !== null) continue;

      let startIdx = 0;
      if (membership.lastReadMessageId) {
        const readIdx = room.messages.findIndex(
          (m) => m.id === membership.lastReadMessageId
        );
        if (readIdx !== -1) {
          startIdx = readIdx + 1;
        }
      }

      let unread = 0;
      let mentions = 0;
      for (let i = startIdx; i < room.messages.length; i++) {
        const msg = room.messages[i];
        if (msg.type !== "message") continue;
        if (msg.deletedAt) continue;
        if (msg.userId === userId) continue;
        if (
          !membership.lastReadMessageId &&
          new Date(msg.timestamp).getTime() <= membership.lastReadAt.getTime()
        ) {
          continue;
        }
        unread += 1;
        if (msg.mentionedUserIds?.includes(userId)) {
          mentions += 1;
        }
      }

      counts.push({ roomId, unread, mentions });
    }

    return counts;
  }

  async getUserLastReadMessageId(
    roomId: string,
    userId: string
  ): Promise<string | null> {
    return this.memberships.get(roomId)?.get(userId)?.lastReadMessageId ?? null;
  }

  async getRoomReadStates(
    roomId: string,
    requesterId: string,
    requesterReadReceipts: boolean
  ): Promise<RoomReadState[]> {
    if (!requesterReadReceipts) return [];

    const map = this.memberships.get(roomId);
    if (!map) return [];

    const states: RoomReadState[] = [];
    for (const [memberId, membership] of map.entries()) {
      if (memberId === requesterId) continue;
      if (!membership.lastReadMessageId) continue;
      const profile = this.userProfiles.get(memberId);
      if (!profile || profile.readReceipts === false) continue;

      states.push({
        userId: profile.id,
        username: profile.username,
        avatarColor: profile.avatarColor,
        avatarImage: profile.image ?? null,
        avatarMode: profile.avatarMode ?? "PHOTO",
        lastReadMessageId: membership.lastReadMessageId,
        readAt: membership.lastReadAt.toISOString(),
      });
    }

    return states;
  }

  private sharesNonDirectRoom(userIdA: string, userIdB: string): boolean {
    for (const [roomId, map] of this.memberships.entries()) {
      const room = this.rooms.get(roomId);
      if (!room || room.isDirect) continue;
      if (map.has(userIdA) && map.has(userIdB)) {
        return true;
      }
    }
    return false;
  }

  private async buildDmSummary(
    room: RoomRecord,
    viewerUserId: string
  ): Promise<DmSummary | null> {
    const map = this.memberships.get(room.id);
    if (!map || !map.has(viewerUserId)) return null;
    const peerId = Array.from(map.keys()).find((id) => id !== viewerUserId);
    if (!peerId) return null;

    const peerProfile = this.userProfiles.get(peerId);
    const online = await this.presence.isUserOnline(peerId);
    let lastMessageAt: string | null = null;
    for (let i = room.messages.length - 1; i >= 0; i--) {
      if (room.messages[i].type === "message") {
        lastMessageAt = room.messages[i].timestamp;
        break;
      }
    }

    return {
      id: room.id,
      peer: {
        id: peerId,
        name: peerProfile?.username?.trim() || "User",
        image: peerProfile?.image ?? null,
        avatarColor: peerProfile?.avatarColor || "#6366f1",
        avatarMode: peerProfile?.avatarMode ?? "PHOTO",
        online,
      },
      lastMessageAt,
      createdAt: room.createdAt ?? new Date().toISOString(),
    };
  }

  async startOrOpenDm(
    requesterId: string,
    targetUserId: string
  ): Promise<StartDmResult> {
    if (requesterId === targetUserId) {
      return { ok: false, error: "Cannot start this conversation." };
    }

    const dmKey = buildDmKey(requesterId, targetUserId);
    for (const room of this.rooms.values()) {
      if (room.isDirect && room.dmKey === dmKey) {
        const map = this.memberships.get(room.id);
        const callerMem = map?.get(requesterId);
        if (callerMem) {
          callerMem.hiddenAt = null;
        }
        const dm = await this.buildDmSummary(room, requesterId);
        if (!dm) {
          return { ok: false, error: "Cannot start this conversation." };
        }
        return { ok: true, dm, created: false };
      }
    }

    // Creating a NEW DM requires target to exist AND share at least one non-direct room
    if (
      !this.userProfiles.has(targetUserId) ||
      !this.sharesNonDirectRoom(requesterId, targetUserId)
    ) {
      return { ok: false, error: "Cannot start this conversation." };
    }

    const slug = buildDmSlug();
    const now = new Date();
    const room: RoomRecord = {
      id: slug,
      name: "",
      description: "",
      isPrivate: true,
      isDirect: true,
      dmKey,
      ownerId: null,
      createdAt: now.toISOString(),
      messages: [],
    };
    this.rooms.set(slug, room);
    const map = new Map<string, InMemoryMembership>();
    map.set(requesterId, {
      role: "initiator",
      lastReadAt: now,
      lastReadMessageId: null,
      hiddenAt: null,
    });
    map.set(targetUserId, {
      role: "member",
      lastReadAt: now,
      lastReadMessageId: null,
      hiddenAt: null,
    });
    this.memberships.set(slug, map);

    const dm = await this.buildDmSummary(room, requesterId);
    if (!dm) {
      return { ok: false, error: "Cannot start this conversation." };
    }
    return { ok: true, dm, created: true };
  }

  async getDmsForUser(userId: string): Promise<DmSummary[]> {
    const results: DmSummary[] = [];
    for (const room of this.rooms.values()) {
      if (!room.isDirect) continue;
      const map = this.memberships.get(room.id);
      const mem = map?.get(userId);
      if (!mem || mem.hiddenAt !== null) continue;
      const hasMessage = room.messages.some((m) => m.type === "message");
      // Empty DMs (0 messages) are visible ONLY to the initiator
      if (!hasMessage && mem.role !== "initiator") continue;
      const summary = await this.buildDmSummary(room, userId);
      if (summary) results.push(summary);
    }
    results.sort((a, b) => {
      const aTime = new Date(a.lastMessageAt ?? a.createdAt).getTime();
      const bTime = new Date(b.lastMessageAt ?? b.createdAt).getTime();
      return bTime - aTime;
    });
    return results;
  }

  async getDmSummaryForUser(
    roomId: string,
    viewerUserId: string
  ): Promise<DmSummary | null> {
    const room = this.rooms.get(roomId);
    if (!room || !room.isDirect) return null;
    return this.buildDmSummary(room, viewerUserId);
  }

  async getDmPeerUserIds(userId: string): Promise<string[]> {
    const peers = new Set<string>();
    for (const room of this.rooms.values()) {
      if (!room.isDirect) continue;
      const map = this.memberships.get(room.id);
      if (!map || !map.has(userId)) continue;
      for (const memberId of map.keys()) {
        if (memberId !== userId) peers.add(memberId);
      }
    }
    return Array.from(peers);
  }

  async hideDmForUser(roomId: string, userId: string): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room || !room.isDirect) return false;
    const mem = this.memberships.get(roomId)?.get(userId);
    if (!mem) return false;
    mem.hiddenAt = new Date();
    return true;
  }

  async unhideDmParticipants(roomId: string): Promise<void> {
    const room = this.rooms.get(roomId);
    if (!room || !room.isDirect) return;
    const map = this.memberships.get(roomId);
    if (!map) return;
    for (const mem of map.values()) {
      mem.hiddenAt = null;
    }
  }

  async searchUsersForDm(
    requesterId: string,
    query: string,
    limit: number
  ): Promise<DmUserSummary[]> {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];

    // Shared-room users only (option b)
    const sharedUserIds = new Set<string>();
    for (const [roomId, map] of this.memberships.entries()) {
      const room = this.rooms.get(roomId);
      if (!room || room.isDirect) continue;
      if (!map.has(requesterId)) continue;
      for (const memberId of map.keys()) {
        if (memberId !== requesterId) sharedUserIds.add(memberId);
      }
    }

    const matches: DmUserSummary[] = [];
    for (const uid of sharedUserIds) {
      const profile = this.userProfiles.get(uid);
      if (!profile) continue;
      if (!profile.username.toLowerCase().includes(normalized)) continue;
      matches.push({
        id: profile.id,
        name: profile.username,
        image: profile.image ?? null,
        avatarColor: profile.avatarColor,
        avatarMode: profile.avatarMode ?? "PHOTO",
      });
    }

    matches.sort((a, b) => a.name.localeCompare(b.name));
    return matches.slice(0, limit);
  }

  async setUserLastRoom(userId: string, roomId: string): Promise<void> {
    this.lastRoomByUser.set(userId, roomId);
  }

  async getUserLastRoom(userId: string): Promise<string | null> {
    return this.lastRoomByUser.get(userId) ?? null;
  }

  getUser(socketId: string): Promise<UserRecord | undefined> {
    return this.presence.getUser(socketId);
  }

  setUser(user: UserRecord): Promise<void> {
    return this.presence.setUser(user);
  }

  deleteUser(socketId: string): Promise<void> {
    return this.presence.deleteUser(socketId);
  }

  refreshUserPresence(socketId: string): Promise<void> {
    return this.presence.refreshUserPresence(socketId);
  }

  getUserSocketCount(userId: string): Promise<number> {
    return this.presence.getUserSocketCount(userId);
  }

  isUserOnline(userId: string): Promise<boolean> {
    return this.presence.isUserOnline(userId);
  }

  setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean> {
    return this.presence.setTyping(roomId, socketId, username);
  }

  clearTyping(roomId: string, socketId: string): Promise<boolean> {
    return this.presence.clearTyping(roomId, socketId);
  }

  getTypingUsers(roomId: string): Promise<TypingUser[]> {
    return this.presence.getTypingUsers(roomId);
  }
}
