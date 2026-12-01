import type { Server as HttpServer } from "node:http";
import type { createAdapter } from "@socket.io/redis-adapter";
import { Server, type Socket } from "socket.io";
import { slugifyRoomName } from "../lib/roomSlug";
import type {
  ChatMessage,
  ClientToServerEvents,
  MessageAttachment,
  RateLimitedEvent,
  ServerToClientEvents,
  SocketData,
  UserRecord,
} from "../types/chat";
import {
  DAILY_UPLOAD_QUOTA_BYTES,
  DM_SEARCH_LIMIT,
  MARK_READ_THROTTLE_MS,
  MAX_ROOM_MEMBERS_QUERY_LIMIT,
  PRESENCE_HEARTBEAT_INTERVAL_MS,
  type AllowedImageMime,
} from "../types/constants";
import {
  confirmUploadSchema,
  createRoomSchema,
  deleteMessageSchema,
  deleteRoomSchema,
  editMessageSchema,
  editRoomSchema,
  formatZodError,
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
  typingEventSchema,
} from "../types/schemas";
import type { SocketAuthenticator } from "./auth";
import { resolveCorsOrigin } from "./cors";
import {
  InMemoryChatRateLimiter,
  type ChatRateLimiter,
  type RateLimitConfigMap,
} from "./rateLimiter";
import {
  buildReplyPreview,
  HISTORY_PAGE_SIZE,
  InMemoryChatStateStore,
  type ChatStateStore,
} from "./state";
import { sanitizeDisplayFileName, type StorageProvider } from "./storage";

export interface AttachChatSocketServerOptions {
  roomCountsThrottleMs?: number;
  presenceHeartbeatIntervalMs?: number;
  markReadThrottleMs?: number;
  dailyUploadQuotaBytes?: number;
  store?: ChatStateStore;
  storageProvider?: StorageProvider | null;
  rateLimiter?: ChatRateLimiter;
  rateLimits?: Partial<RateLimitConfigMap>;
  allowedOriginsEnv?: string;
  isProduction?: boolean;
  authenticateSocket?: SocketAuthenticator;
  adapter?: ReturnType<typeof createAdapter>;
}

export type ChatSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

type ChatServerSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function userRoomName(userId: string): string {
  return `user:${userId}`;
}

export function attachChatSocketServer(
  httpServer: HttpServer,
  options: AttachChatSocketServerOptions = {}
): { io: ChatSocketServer; store: ChatStateStore } {
  const roomCountsThrottleMs = options.roomCountsThrottleMs ?? 1000;
  const presenceHeartbeatIntervalMs =
    options.presenceHeartbeatIntervalMs ?? PRESENCE_HEARTBEAT_INTERVAL_MS;
  const markReadThrottleMs =
    options.markReadThrottleMs ?? MARK_READ_THROTTLE_MS;
  const dailyUploadQuotaBytes =
    options.dailyUploadQuotaBytes ?? DAILY_UPLOAD_QUOTA_BYTES;
  const store: ChatStateStore = options.store ?? new InMemoryChatStateStore();
  const storage: StorageProvider | null = options.storageProvider ?? null;
  const rateLimiter: ChatRateLimiter =
    options.rateLimiter ?? new InMemoryChatRateLimiter(options.rateLimits);
  const authenticateSocket: SocketAuthenticator =
    options.authenticateSocket ?? (async () => null);

  const isProduction =
    options.isProduction ??
    (process.env.NODE_ENV === "production" || process.argv.includes("--prod"));
  const corsOrigin = resolveCorsOrigin({
    allowedOriginsEnv: options.allowedOriginsEnv ?? process.env.ALLOWED_ORIGINS,
    isProduction,
  });

  const io: ChatSocketServer = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    path: "/api/socketio",
    cors: {
      origin: corsOrigin,
      methods: ["GET", "POST"],
      credentials: true,
    },
    ...(options.adapter ? { adapter: options.adapter } : {}),
  });

  // Authenticate every Socket.IO handshake via session cookie (or injected authenticator)
  io.use(async (socket, next) => {
    try {
      const user = await authenticateSocket(socket);
      if (!user) {
        next(new Error("Unauthorized"));
        return;
      }
      socket.data.user = user;
      next();
    } catch (err) {
      console.error("> Socket authentication error:", err);
      next(new Error("Unauthorized"));
    }
  });

  async function enforceRateLimit(
    socket: ChatServerSocket,
    event: RateLimitedEvent,
    ack?: (res: { ok: false; error: string }) => void
  ): Promise<boolean> {
    const result = await rateLimiter.consume(event, socket.id);
    if (result.allowed) return true;

    const retrySeconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    const message = `Rate limit exceeded for ${event}. Please try again in ${retrySeconds}s.`;
    socket.emit("rate_limited", {
      event,
      retryAfterMs: result.retryAfterMs,
      message,
    });
    ack?.({ ok: false, error: message });
    return false;
  }

  async function clearTypingAndBroadcast(
    roomId: string,
    socketId: string
  ): Promise<void> {
    if (await store.clearTyping(roomId, socketId)) {
      io.to(roomId).emit("typing_update", await store.getTypingUsers(roomId));
    }
  }

  /**
   * Notifies a user's DM peers when their shared-store online state transitions
   * 0 -> 1 or 1 -> 0 across all instances.
   * Note: Online presence is visible to DM peers regardless of `readReceipts`.
   */
  async function notifyDmPeersPresence(
    userId: string,
    online: boolean
  ): Promise<void> {
    const peerIds = await store.getDmPeerUserIds(userId);
    for (const peerId of peerIds) {
      io.to(userRoomName(peerId)).emit("user_presence", { userId, online });
    }
  }

  async function broadcastRoomsListToAuthorizedSockets(
    targetRoomId?: string
  ): Promise<void> {
    const sockets = await io.fetchSockets();
    await Promise.all(
      sockets.map(async (s) => {
        const authUser = s.data.user;
        if (!authUser) return;
        if (
          targetRoomId &&
          !(await store.canAccessRoom(targetRoomId, authUser.id))
        ) {
          return;
        }
        const list = await store.getRoomsForUser(authUser.id);
        s.emit("rooms_list", list);
      })
    );
  }

  let lastCountsEmitAt = 0;
  let countsTimer: ReturnType<typeof setTimeout> | null = null;

  function emitRoomCounts(): void {
    void store
      .getPublicRoomCounts()
      .then((counts) => {
        io.emit("room_counts", counts);
      })
      .catch((err) => {
        console.error("> Failed to broadcast room counts:", err);
      });
  }

  function scheduleRoomCountsBroadcast(): void {
    const now = Date.now();
    const elapsed = now - lastCountsEmitAt;

    if (elapsed >= roomCountsThrottleMs) {
      if (countsTimer) {
        clearTimeout(countsTimer);
        countsTimer = null;
      }
      lastCountsEmitAt = now;
      emitRoomCounts();
      return;
    }

    if (!countsTimer) {
      countsTimer = setTimeout(() => {
        countsTimer = null;
        lastCountsEmitAt = Date.now();
        emitRoomCounts();
      }, roomCountsThrottleMs - elapsed);
      countsTimer.unref();
    }
  }

  // Coalescing mark_read throttle per (userId, roomId)
  interface PendingMarkRead {
    lastWriteAt: number;
    timer: ReturnType<typeof setTimeout> | null;
    latestMessageId: string;
    authUser: SocketData["user"];
    pendingAcks: Array<(res: { ok: boolean; error?: string }) => void>;
  }
  const markReadThrottleMap = new Map<string, PendingMarkRead>();

  async function executeMarkRead(
    roomId: string,
    messageId: string,
    authUser: SocketData["user"]
  ): Promise<{ ok: boolean; error?: string }> {
    const result = await store.markReadForward(roomId, authUser.id, messageId);
    if (!result) {
      return { ok: false, error: "Message not found in this room." };
    }

    if (result.updated) {
      io.to(userRoomName(authUser.id)).emit("unread_update", {
        roomId,
        unread: 0,
        mentions: 0,
      });

      if (authUser.readReceipts !== false) {
        io.to(roomId).emit("read_update", {
          roomId,
          userId: authUser.id,
          username: authUser.username,
          avatarColor: authUser.avatarColor,
          avatarImage: authUser.image ?? null,
          avatarMode: authUser.avatarMode ?? "PHOTO",
          lastReadMessageId: result.lastReadMessageId,
          readAt: result.readAt,
        });
      }
    }

    return { ok: true };
  }

  const activeHeartbeats = new Set<ReturnType<typeof setInterval>>();

  httpServer.once("close", () => {
    if (countsTimer) {
      clearTimeout(countsTimer);
      countsTimer = null;
    }
    for (const timer of activeHeartbeats) {
      clearInterval(timer);
    }
    activeHeartbeats.clear();
    for (const entry of markReadThrottleMap.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
    markReadThrottleMap.clear();
  });

  io.on("connection", (socket) => {
    const authUser = socket.data.user;
    store.registerUserProfile?.(authUser);

    // Join personal per-user room for multi-tab sync and unread updates
    void socket.join(userRoomName(authUser.id));

    // Advertise server capabilities (e.g. whether R2 image uploads are enabled)
    socket.emit("server_config", {
      uploadsEnabled: Boolean(storage?.isConfigured),
    });

    const heartbeatTimer = setInterval(() => {
      void store.refreshUserPresence(socket.id).catch((err) => {
        console.error("> Failed to refresh presence TTL:", err);
      });
    }, presenceHeartbeatIntervalMs);
    heartbeatTimer.unref();
    activeHeartbeats.add(heartbeatTimer);

    void Promise.all([
      store.getRoomsForUser(authUser.id),
      store.getDmsForUser(authUser.id),
      store.getUnreadCountsForUser(authUser.id),
    ])
      .then(([summary, dms, unreadCounts]) => {
        socket.emit("rooms_list", summary);
        socket.emit("dm_list", dms);
        socket.emit("unread_counts", unreadCounts);
      })
      .catch((err) => {
        console.error(
          "> Failed to load initial rooms/dms/unreads on connect:",
          err
        );
      });

    socket.on("join_room", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "join_room", ack))) return;

        const parsed = joinRoomSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId: targetRoomId } = parsed.data;
        const roomMeta = await store.getRoomMeta(targetRoomId);
        if (!roomMeta) {
          ack?.({ ok: false, error: "Room does not exist." });
          return;
        }

        if (!(await store.canAccessRoom(targetRoomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this private room.",
          });
          return;
        }

        const prev = await store.getUser(socket.id);
        const prevRoomMeta = prev ? await store.getRoomMeta(prev.roomId) : null;
        if (prev && prev.roomId !== targetRoomId) {
          socket.leave(prev.roomId);
          await clearTypingAndBroadcast(prev.roomId, socket.id);

          if (!prevRoomMeta?.isDirect) {
            const leaveMsg = await store.pushMessage(prev.roomId, {
              id: makeMessageId(),
              type: "system",
              sender: "System",
              content: `${prev.username} left #${prev.roomId}`,
              roomId: prev.roomId,
              timestamp: new Date().toISOString(),
            });
            io.to(prev.roomId).emit("new_message", leaveMsg);
          }
        }

        const prevSocketCount = await store.getUserSocketCount(authUser.id);
        const isRoomChange = !prev || prev.roomId !== targetRoomId;
        const userRecord: UserRecord = {
          id: socket.id,
          userId: authUser.id,
          username: authUser.username,
          avatarColor: authUser.avatarColor,
          avatarImage: authUser.image ?? null,
          avatarMode: authUser.avatarMode ?? "PHOTO",
          roomId: targetRoomId,
        };
        await store.setUser(userRecord);
        socket.join(targetRoomId);

        if (prevSocketCount === 0) {
          await notifyDmPeersPresence(authUser.id, true);
        }

        // Upsert Membership row for non-direct rooms so read state & unreads work everywhere
        if (!roomMeta.isDirect) {
          await store.ensureMembership(targetRoomId, authUser.id, "member");
        }
        await store.setUserLastRoom(authUser.id, targetRoomId);

        if (prev && prev.roomId !== targetRoomId && !prevRoomMeta?.isDirect) {
          io.to(prev.roomId).emit(
            "room_users",
            await store.getUsersInRoom(prev.roomId)
          );
        }

        const [history, lastReadMessageId, readStates] = await Promise.all([
          store.getRoomHistory(targetRoomId, {
            limit: HISTORY_PAGE_SIZE,
            viewerUserId: authUser.id,
          }),
          store.getUserLastReadMessageId(targetRoomId, authUser.id),
          store.getRoomReadStates(
            targetRoomId,
            authUser.id,
            authUser.readReceipts !== false
          ),
        ]);

        socket.emit("room_history", {
          roomId: targetRoomId,
          messages: history.messages,
          hasMore: history.hasMore,
          nextCursor: history.nextCursor,
          lastReadMessageId,
          readStates,
        });

        if (isRoomChange && !roomMeta.isDirect) {
          const joinMsg = await store.pushMessage(targetRoomId, {
            id: makeMessageId(),
            type: "system",
            sender: "System",
            content: `${authUser.username} joined #${targetRoomId}`,
            roomId: targetRoomId,
            timestamp: new Date().toISOString(),
          });
          io.to(targetRoomId).emit("new_message", joinMsg);
        }

        if (!roomMeta.isDirect) {
          io.to(targetRoomId).emit(
            "room_users",
            await store.getUsersInRoom(targetRoomId)
          );
        } else {
          socket.emit("room_users", []);
        }
        if (!roomMeta.isDirect || (prev && !prevRoomMeta?.isDirect)) {
          scheduleRoomCountsBroadcast();
        }

        socket.emit("typing_update", await store.getTypingUsers(targetRoomId));

        ack?.({ ok: true, user: userRecord, roomId: targetRoomId });
      } catch (err) {
        console.error("> Error in join_room:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("create_room", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "create_room", ack))) return;

        const parsed = createRoomSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const slug = slugifyRoomName(parsed.data.name);

        if (!slug) {
          ack?.({ ok: false, error: "Enter a valid room name." });
          return;
        }
        if (await store.hasRoom(slug)) {
          ack?.({ ok: false, error: `Room #${slug} already exists.` });
          return;
        }

        const isPrivate = Boolean(parsed.data.isPrivate);
        const summary = await store.createRoom({
          id: slug,
          name: slug,
          description: parsed.data.description || "Custom chat room",
          isPrivate,
          ownerId: authUser.id,
        });

        if (isPrivate) {
          socket.emit("rooms_list", await store.getRoomsForUser(authUser.id));
        } else {
          await broadcastRoomsListToAuthorizedSockets();
        }
        ack?.({ ok: true, room: summary });
      } catch (err) {
        console.error("> Error in create_room:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("edit_room", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "edit_room", ack))) return;

        const parsed = editRoomSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId, name, description, isPrivate } = parsed.data;
        const roomMeta = await store.getRoomMeta(roomId);
        if (!roomMeta) {
          ack?.({ ok: false, error: "Room does not exist." });
          return;
        }
        if (roomMeta.isDirect || !roomMeta.ownerId || roomMeta.ownerId !== authUser.id) {
          ack?.({
            ok: false,
            error: "Forbidden: only the room owner can edit this room.",
          });
          return;
        }

        const updated = await store.updateRoom(roomId, {
          name,
          description,
          isPrivate,
        });
        if (!updated) {
          ack?.({ ok: false, error: "Room does not exist." });
          return;
        }

        await broadcastRoomsListToAuthorizedSockets();
        ack?.({ ok: true, room: updated });
      } catch (err) {
        console.error("> Error in edit_room:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("delete_room", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "delete_room", ack))) return;

        const parsed = deleteRoomSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId } = parsed.data;
        const roomMeta = await store.getRoomMeta(roomId);
        if (!roomMeta) {
          ack?.({ ok: false, error: "Room does not exist." });
          return;
        }
        if (roomMeta.isDirect || !roomMeta.ownerId || roomMeta.ownerId !== authUser.id) {
          ack?.({
            ok: false,
            error: "Forbidden: only the room owner can delete this room.",
          });
          return;
        }

        io.to(roomId).emit("room_deleted", { roomId });

        const socketsInRoom = await io.in(roomId).fetchSockets();
        for (const s of socketsInRoom) {
          s.leave(roomId);
          await store.deleteUser(s.id);
        }

        await store.deleteRoom(roomId);
        await broadcastRoomsListToAuthorizedSockets();
        ack?.({ ok: true, roomId });
      } catch (err) {
        console.error("> Error in delete_room:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("send_message", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "send_message", ack))) return;

        const parsed = sendMessageSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const user = await store.getUser(socket.id);
        if (!user) {
          ack?.({ ok: false, error: "Join a room first." });
          return;
        }

        if (!(await store.canAccessRoom(user.roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        // Validate replyToId if provided (must exist in same room and not be deleted)
        let replyToPreview = null;
        if (parsed.data.replyToId) {
          const replyTarget = await store.getMessageById(parsed.data.replyToId);
          if (
            !replyTarget ||
            replyTarget.roomId !== user.roomId ||
            replyTarget.type !== "message" ||
            replyTarget.deletedAt
          ) {
            ack?.({
              ok: false,
              error: "Reply target message is not available in this room.",
            });
            return;
          }
          replyToPreview = buildReplyPreview(replyTarget);
        }

        // Validate attachmentIds if provided (owner, same room, READY, unattached)
        const attachmentIds = parsed.data.attachmentIds ?? [];
        let messageAttachments: MessageAttachment[] = [];
        if (attachmentIds.length > 0) {
          if (!storage?.isConfigured) {
            ack?.({
              ok: false,
              error: "Image uploads are not configured on this server.",
            });
            return;
          }
          const validated = await store.validateAndPrepareAttachments(
            attachmentIds,
            authUser.id,
            user.roomId
          );
          if (!validated.ok) {
            ack?.({ ok: false, error: validated.error });
            return;
          }
          messageAttachments = validated.attachments.map((att) => ({
            id: att.id,
            url: `/api/attachments/${att.id}`,
            fileName: att.fileName,
            width: att.width,
            height: att.height,
            mime: att.mime,
            size: att.size,
          }));
        }

        const roomMeta = await store.getRoomMeta(user.roomId);
        const isDirectRoom = Boolean(roomMeta?.isDirect);

        // Validate mentionedUserIds against room access; disabled in DMs
        const uniqueMentionIds = isDirectRoom
          ? []
          : Array.from(new Set(parsed.data.mentionedUserIds ?? []));
        const validMentionIds: string[] = [];
        for (const mentionedId of uniqueMentionIds) {
          if (await store.canAccessRoom(user.roomId, mentionedId)) {
            validMentionIds.push(mentionedId);
          }
        }

        const draft: ChatMessage = {
          id: makeMessageId(),
          type: "message",
          sender: user.username,
          senderId: socket.id,
          userId: authUser.id,
          clientId: parsed.data.clientId,
          avatarColor: user.avatarColor,
          avatarImage: user.avatarImage ?? authUser.image ?? null,
          avatarMode: user.avatarMode ?? authUser.avatarMode ?? "PHOTO",
          mentionedUserIds: validMentionIds,
          content: parsed.data.content,
          roomId: user.roomId,
          timestamp: new Date().toISOString(),
          editedAt: null,
          deletedAt: null,
          replyToId: parsed.data.replyToId ?? null,
          replyTo: replyToPreview,
          reactions: [],
          attachments: messageAttachments,
        };

        const { message: savedMsg, created } =
          await store.pushMessageWithIdempotency(user.roomId, draft);

        const msg: ChatMessage =
          messageAttachments.length > 0
            ? { ...savedMsg, attachments: messageAttachments }
            : savedMsg;

        if (created) {
          if (attachmentIds.length > 0) {
            await store.attachToMessage(msg.id, attachmentIds);
          }
          await clearTypingAndBroadcast(user.roomId, socket.id);
          io.to(user.roomId).emit("new_message", msg);

          // Notify members not currently viewing this room via user:<id>
          const [memberIds, activeUsers] = await Promise.all([
            store.getRoomMemberUserIds(user.roomId),
            store.getUsersInRoom(user.roomId),
          ]);

          if (isDirectRoom) {
            await store.unhideDmParticipants(user.roomId);
            await Promise.all(
              memberIds.map(async (memberId) => {
                const summary = await store.getDmSummaryForUser(
                  user.roomId,
                  memberId
                );
                if (summary) {
                  io.to(userRoomName(memberId)).emit("dm_updated", summary);
                }
              })
            );
          }

          const activeUserIds = new Set(activeUsers.map((u) => u.userId));
          const mentionSet = new Set(validMentionIds);

          for (const memberId of memberIds) {
            if (memberId === authUser.id) continue;
            if (activeUserIds.has(memberId)) continue;
            io.to(userRoomName(memberId)).emit("unread_update", {
              roomId: user.roomId,
              unreadDelta: 1,
              mentionDelta: mentionSet.has(memberId) ? 1 : 0,
            });
          }
        }

        ack?.({ ok: true, message: msg, clientId: parsed.data.clientId });
      } catch (err) {
        console.error("> Error in send_message:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("edit_message", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "edit_message", ack))) return;

        const parsed = editMessageSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { messageId, content, mentionedUserIds } = parsed.data;
        const target = await store.getMessageById(messageId);
        if (!target) {
          ack?.({ ok: false, error: "Message not found." });
          return;
        }

        if (!(await store.canAccessRoom(target.roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const targetRoomMeta = await store.getRoomMeta(target.roomId);
        const uniqueMentionIds = targetRoomMeta?.isDirect
          ? []
          : Array.from(new Set(mentionedUserIds ?? []));
        const validMentionIds: string[] = [];
        for (const mentionedId of uniqueMentionIds) {
          if (await store.canAccessRoom(target.roomId, mentionedId)) {
            validMentionIds.push(mentionedId);
          }
        }

        const result = await store.editMessage(
          messageId,
          authUser.id,
          content,
          validMentionIds
        );
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        io.to(result.roomId).emit("message_updated", {
          roomId: result.roomId,
          id: result.message.id,
          content: result.message.content,
          editedAt: result.message.editedAt ?? new Date().toISOString(),
          mentionedUserIds: result.message.mentionedUserIds ?? [],
        });

        ack?.({ ok: true, message: result.message });
      } catch (err) {
        console.error("> Error in edit_message:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("delete_message", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "delete_message", ack))) return;

        const parsed = deleteMessageSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { messageId } = parsed.data;
        const target = await store.getMessageById(messageId);
        if (!target) {
          ack?.({ ok: false, error: "Message not found." });
          return;
        }

        if (!(await store.canAccessRoom(target.roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const result = await store.softDeleteMessage(messageId, authUser.id);
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        if (storage && result.deletedAttachmentKeys.length > 0) {
          void Promise.allSettled(
            result.deletedAttachmentKeys.map((key) =>
              storage.delete(key).catch((err) => {
                console.error(
                  `> Best-effort storage delete failed for ${key} (cleanup job will retry):`,
                  err
                );
              })
            )
          );
        }

        io.to(result.roomId).emit("message_deleted", {
          roomId: result.roomId,
          id: messageId,
          deletedAt: result.deletedAt,
          deletedBy: authUser.id,
        });

        ack?.({ ok: true });
      } catch (err) {
        console.error("> Error in delete_message:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("toggle_reaction", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "toggle_reaction", ack))) return;

        const parsed = toggleReactionSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { messageId, emoji } = parsed.data;
        const target = await store.getMessageById(messageId);
        if (!target) {
          ack?.({ ok: false, error: "Message not found." });
          return;
        }

        if (!(await store.canAccessRoom(target.roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const result = await store.toggleReaction(
          messageId,
          authUser.id,
          emoji
        );
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        io.to(result.roomId).emit("reaction_update", {
          roomId: result.roomId,
          messageId,
          emoji: result.emoji,
          count: result.count,
          userIds: result.userIds,
          actorUserId: authUser.id,
          reacted: result.reacted,
        });

        ack?.({ ok: true, count: result.count, reacted: result.reacted });
      } catch (err) {
        console.error("> Error in toggle_reaction:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("request_upload", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "request_upload", ack))) return;

        if (!storage?.isConfigured) {
          ack?.({
            ok: false,
            error: "Image uploads are not configured on this server.",
          });
          return;
        }

        const parsed = requestUploadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId, fileName, mime, size } = parsed.data;
        if (!(await store.canAccessRoom(roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const usedBytes = await store.getUserUploadedBytesSince(
          authUser.id,
          since
        );
        if (usedBytes + size > dailyUploadQuotaBytes) {
          ack?.({
            ok: false,
            error: "Daily upload quota exceeded. Please try again tomorrow.",
          });
          return;
        }

        const safeName = sanitizeDisplayFileName(fileName);
        const created = await storage.createUpload({
          roomId,
          userId: authUser.id,
          fileName: safeName,
          mime,
          size,
        });

        const pending = await store.createPendingAttachment({
          uploaderId: authUser.id,
          roomId,
          key: created.key,
          fileName: safeName,
          mime,
          size,
        });

        ack?.({
          ok: true,
          attachmentId: pending.id,
          uploadUrl: created.upload.uploadUrl,
          upload: created.upload,
          expiresAt: created.upload.expiresAt,
        });
      } catch (err) {
        console.error("> Error in request_upload:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("confirm_upload", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "confirm_upload", ack))) return;

        if (!storage?.isConfigured) {
          ack?.({
            ok: false,
            error: "Image uploads are not configured on this server.",
          });
          return;
        }

        const parsed = confirmUploadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const att = await store.getAttachmentById(parsed.data.attachmentId);
        if (!att) {
          ack?.({ ok: false, error: "Attachment not found." });
          return;
        }
        if (att.uploaderId !== authUser.id) {
          ack?.({
            ok: false,
            error: "Forbidden: attachment belongs to another user.",
          });
          return;
        }
        if (att.status !== "PENDING") {
          ack?.({ ok: false, error: "Attachment is not pending confirmation." });
          return;
        }
        if (!(await store.canAccessRoom(att.roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const rejectAndDelete = async (error: string) => {
          await store.markAttachmentDeleted(att.id);
          await storage.delete(att.key).catch((err) => {
            console.error(`> Failed to delete rejected upload ${att.key}:`, err);
          });
          ack?.({ ok: false, retryable: false, error });
        };

        const verified = await storage.verifyUpload({
          key: att.key,
          expectedMime: att.mime as AllowedImageMime,
          expectedSize: att.size,
        });

        if (!verified.ok) {
          if (verified.retryable) {
            // Transient error (e.g. Cloudinary Admin API 429): keep PENDING & do NOT delete remote object
            ack?.({ ok: false, retryable: true, error: verified.error });
            return;
          }
          await rejectAndDelete(verified.error);
          return;
        }

        const ready = await store.markAttachmentReady(att.id, {
          mime: verified.mime,
          size: verified.size,
          width: verified.width,
          height: verified.height,
        });
        if (!ready) {
          await rejectAndDelete("Attachment could not be finalized.");
          return;
        }

        ack?.({ ok: true, attachment: {
            id: ready.id,
            url: `/api/attachments/${ready.id}`,
            fileName: ready.fileName,
            width: ready.width,
            height: ready.height,
            mime: ready.mime,
            size: ready.size,
          } });
      } catch (err) {
        console.error("> Error in confirm_upload:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("start_dm", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "start_dm", ack))) return;

        const parsed = startDmSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const result = await store.startOrOpenDm(
          authUser.id,
          parsed.data.userId
        );
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        // Sync caller's own tabs; recipient only sees it once the first message is sent
        io.to(userRoomName(authUser.id)).emit("dm_updated", result.dm);
        ack?.({ ok: true, dm: result.dm });
      } catch (err) {
        console.error("> Error in start_dm:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("search_users", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "search_users", ack))) return;

        const parsed = searchUsersSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const users = await store.searchUsersForDm(
          authUser.id,
          parsed.data.query,
          DM_SEARCH_LIMIT
        );
        ack?.({ ok: true, users });
      } catch (err) {
        console.error("> Error in search_users:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("hide_dm", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "hide_dm", ack))) return;

        const parsed = hideDmSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId } = parsed.data;
        if (!(await store.canAccessRoom(roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this conversation.",
          });
          return;
        }

        const hidden = await store.hideDmForUser(roomId, authUser.id);
        if (!hidden) {
          ack?.({ ok: false, error: "Conversation not found." });
          return;
        }

        const updatedList = await store.getDmsForUser(authUser.id);
        io.to(userRoomName(authUser.id)).emit("dm_list", updatedList);
        ack?.({ ok: true });
      } catch (err) {
        console.error("> Error in hide_dm:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("mark_read", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "mark_read", ack))) return;

        const parsed = markReadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId, messageId } = parsed.data;
        if (!(await store.canAccessRoom(roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const key = `${authUser.id}:${roomId}`;
        const now = Date.now();
        const existing = markReadThrottleMap.get(key);

        if (
          !existing ||
          (existing.timer === null &&
            now - existing.lastWriteAt >= markReadThrottleMs)
        ) {
          markReadThrottleMap.set(key, {
            lastWriteAt: now,
            timer: null,
            latestMessageId: messageId,
            authUser,
            pendingAcks: [],
          });
          const res = await executeMarkRead(roomId, messageId, authUser);
          ack?.(res);
          return;
        }

        // Coalesce rapid mark_read calls to the latest messageId
        existing.latestMessageId = messageId;
        existing.authUser = authUser;
        if (ack) existing.pendingAcks.push(ack);

        if (!existing.timer) {
          const delay = Math.max(
            0,
            markReadThrottleMs - (now - existing.lastWriteAt)
          );
          existing.timer = setTimeout(() => {
            existing.timer = null;
            existing.lastWriteAt = Date.now();
            const acksToFlush = existing.pendingAcks.splice(0);
            const targetId = existing.latestMessageId;
            const targetUser = existing.authUser;
            void executeMarkRead(roomId, targetId, targetUser)
              .then((res) => {
                for (const fn of acksToFlush) fn(res);
              })
              .catch((err) => {
                console.error("> Error in throttled mark_read:", err);
                for (const fn of acksToFlush) {
                  fn({ ok: false, error: "Internal server error." });
                }
              });
          }, delay);
          existing.timer.unref();
        }
      } catch (err) {
        console.error("> Error in mark_read:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("mark_all_read", async (...args: unknown[]) => {
      const ack =
        typeof args[args.length - 1] === "function"
          ? (args[args.length - 1] as (res: {
              ok: boolean;
              error?: string;
            }) => void)
          : undefined;
      const rawPayload = typeof args[0] === "function" ? undefined : args[0];

      try {
        if (!(await enforceRateLimit(socket, "mark_all_read", ack))) return;

        const parsed = markAllReadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        await store.markAllRoomsRead(authUser.id);
        const counts = await store.getUnreadCountsForUser(authUser.id);
        io.to(userRoomName(authUser.id)).emit("unread_counts", counts);
        ack?.({ ok: true });
      } catch (err) {
        console.error("> Error in mark_all_read:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("room_members", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "room_members", ack))) return;

        const parsed = roomMembersSchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const { roomId, query = "", limit = MAX_ROOM_MEMBERS_QUERY_LIMIT } =
          parsed.data;

        if (!(await store.canAccessRoom(roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this room.",
          });
          return;
        }

        const members = await store.searchRoomMembers(roomId, query, limit);
        ack?.({ ok: true, members });
      } catch (err) {
        console.error("> Error in room_members:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("load_more_history", async (rawPayload, ack) => {
      try {
        if (!(await enforceRateLimit(socket, "load_more_history", ack))) return;

        const parsed = loadMoreHistorySchema.safeParse(rawPayload);
        if (!parsed.success) {
          ack?.({ ok: false, error: formatZodError(parsed.error) });
          return;
        }

        const user = await store.getUser(socket.id);
        if (!user) {
          ack?.({ ok: false, error: "Join a room first." });
          return;
        }

        const { roomId, cursor, limit } = parsed.data;
        if (!(await store.hasRoom(roomId))) {
          ack?.({ ok: false, error: "Room does not exist." });
          return;
        }
        if (!(await store.canAccessRoom(roomId, authUser.id))) {
          ack?.({
            ok: false,
            error: "Forbidden: you do not have access to this private room.",
          });
          return;
        }

        const page = await store.getRoomHistory(roomId, {
          limit: limit ?? HISTORY_PAGE_SIZE,
          beforeId: cursor,
          viewerUserId: authUser.id,
        });

        ack?.({
          ok: true,
          messages: page.messages,
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
        });
      } catch (err) {
        console.error("> Error in load_more_history:", err);
        ack?.({ ok: false, error: "Internal server error." });
      }
    });

    socket.on("typing_start", async (...args: unknown[]) => {
      const ack =
        typeof args[args.length - 1] === "function"
          ? (args[args.length - 1] as (res: {
              ok: boolean;
              error?: string;
            }) => void)
          : undefined;
      const rawPayload = typeof args[0] === "function" ? undefined : args[0];

      const parsed = typingEventSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: formatZodError(parsed.error) });
        return;
      }

      if (!(await enforceRateLimit(socket, "typing_start", ack))) return;

      const user = await store.getUser(socket.id);
      if (!user) return;
      if (await store.setTyping(user.roomId, socket.id, user.username)) {
        io.to(user.roomId).emit(
          "typing_update",
          await store.getTypingUsers(user.roomId)
        );
      }
    });

    socket.on("typing_stop", async (...args: unknown[]) => {
      const ack =
        typeof args[args.length - 1] === "function"
          ? (args[args.length - 1] as (res: {
              ok: boolean;
              error?: string;
            }) => void)
          : undefined;
      const rawPayload = typeof args[0] === "function" ? undefined : args[0];

      const parsed = typingEventSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: formatZodError(parsed.error) });
        return;
      }

      const user = await store.getUser(socket.id);
      if (!user) return;
      await clearTypingAndBroadcast(user.roomId, socket.id);
    });

    socket.on("disconnect", async () => {
      clearInterval(heartbeatTimer);
      activeHeartbeats.delete(heartbeatTimer);
      try {
        const user = await store.getUser(socket.id);
        if (!user) return;
        const roomMeta = await store.getRoomMeta(user.roomId);
        await store.deleteUser(socket.id);
        await clearTypingAndBroadcast(user.roomId, socket.id);

        const remainingSockets = await store.getUserSocketCount(authUser.id);
        if (remainingSockets === 0) {
          await notifyDmPeersPresence(authUser.id, false);
        }

        if (!roomMeta?.isDirect) {
          const leaveMsg = await store.pushMessage(user.roomId, {
            id: makeMessageId(),
            type: "system",
            sender: "System",
            content: `${user.username} left the chat`,
            roomId: user.roomId,
            timestamp: new Date().toISOString(),
          });
          io.to(user.roomId).emit("new_message", leaveMsg);
          io.to(user.roomId).emit(
            "room_users",
            await store.getUsersInRoom(user.roomId)
          );
          scheduleRoomCountsBroadcast();
        }
      } catch (err) {
        console.error("> Error during socket disconnect cleanup:", err);
      }
    });
  });

  return { io, store };
}
