"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useRoomActions } from "@/hooks/useRoomActions";
import { getSocket } from "@/lib/socket";
import { rejoinOnReconnect } from "@/lib/chatActions";
import JoinScreen from "@/components/JoinScreen";
import ChatWorkspace from "@/components/chat/ChatWorkspace";
import { MENTION_NOTIFICATIONS_STORAGE_KEY } from "@/components/chat/ProfileModal";
import WorkspaceSkeleton from "@/components/chat/WorkspaceSkeleton";
import type {
  AvatarMode,
  ChatMessage,
  DmSummary,
  DmUserSummary,
  MessageDeletedPayload,
  MessageUpdatedPayload,
  OnlineUser,
  RateLimitedPayload,
  ReactionSummary,
  ReactionUpdatePayload,
  ReadUpdatePayload,
  RoomCounts,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
  RoomUnreadCount,
  ServerConfigPayload,
  TypingUser,
  UnreadUpdatePayload,
  UserPresencePayload,
} from "@/types/chat";
import {
  formatZodError,
  sendMessageSchema,
  toggleReactionSchema,
  updateProfileSchema,
} from "@/types/schemas";
import {
  MAX_ROOM_MEMBERS_QUERY_LIMIT,
  PROFILE_RECONNECT_DELAY_MS,
  REPLY_SNIPPET_MAX_LENGTH,
  SEND_ACK_TIMEOUT_MS,
} from "@/types/constants";

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function findFirstUnreadMessageId(
  history: ChatMessage[],
  lastReadMessageId: string | null | undefined,
  currentUserId: string
): string | null {
  if (!lastReadMessageId) return null;
  const idx = history.findIndex((m) => m.id === lastReadMessageId);
  if (idx === -1) return null;
  for (let i = idx + 1; i < history.length; i++) {
    const m = history[i];
    if (m.type === "message" && !m.deletedAt && m.userId !== currentUserId) {
      return m.id;
    }
  }
  return null;
}

function applyOptimisticReaction(
  reactions: ReactionSummary[],
  emoji: string
): ReactionSummary[] {
  const existing = reactions.find((r) => r.emoji === emoji);
  if (!existing) {
    return [...reactions, { emoji, count: 1, reactedByMe: true }];
  }
  if (existing.reactedByMe) {
    if (existing.count <= 1) {
      return reactions.filter((r) => r.emoji !== emoji);
    }
    return reactions.map((r) =>
      r.emoji === emoji
        ? { ...r, count: r.count - 1, reactedByMe: false }
        : r
    );
  }
  return reactions.map((r) =>
    r.emoji === emoji ? { ...r, count: r.count + 1, reactedByMe: true } : r
  );
}

function applyReactionUpdate(
  reactions: ReactionSummary[],
  payload: ReactionUpdatePayload,
  currentUserId: string
): ReactionSummary[] {
  if (payload.count <= 0) {
    return reactions.filter((r) => r.emoji !== payload.emoji);
  }
  const idx = reactions.findIndex((r) => r.emoji === payload.emoji);
  const nextReactedByMe =
    payload.actorUserId === currentUserId
      ? payload.reacted
      : (reactions[idx]?.reactedByMe ?? false);
  const nextEntry: ReactionSummary = {
    emoji: payload.emoji,
    count: payload.count,
    reactedByMe: nextReactedByMe,
  };
  if (idx === -1) {
    return [...reactions, nextEntry];
  }
  const copy = [...reactions];
  copy[idx] = nextEntry;
  return copy;
}

export default function HomePage() {
  const { data: session, status, update: updateSession } = useSession();

  const [connected, setConnected] = useState(false);
  const [uploadsEnabled, setUploadsEnabled] = useState(false);
  const [socketId, setSocketId] = useState<string | undefined>(undefined);
  const [currentRoomId, setCurrentRoomId] = useState("general");
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [dms, setDms] = useState<DmSummary[]>([]);
  const dmsRef = useRef<DmSummary[]>([]);
  dmsRef.current = dms;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [nextHistoryCursor, setNextHistoryCursor] = useState<string | null>(
    null
  );
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [unreadByRoom, setUnreadByRoom] = useState<
    Record<string, RoomUnreadCount>
  >({});
  const [unreadDividerMessageId, setUnreadDividerMessageId] = useState<
    string | null
  >(null);
  const [readStates, setReadStates] = useState<RoomReadState[]>([]);
  const [searchedMembers, setSearchedMembers] = useState<RoomMemberSummary[]>(
    []
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tabHidden, setTabHidden] = useState(false);

  const currentUser = session?.user;
  const username =
    currentUser?.name?.trim() ||
    currentUser?.email?.split("@")[0] ||
    "User";
  const avatarColor = currentUser?.avatarColor || "#6366f1";
  const avatarMode: AvatarMode = currentUser?.avatarMode ?? "PHOTO";
  const readReceipts = currentUser?.readReceipts ?? true;
  const initialRoom = currentUser?.lastRoomId || "general";

  const currentRoomRef = useRef(initialRoom);
  const initializedRoomRef = useRef(false);
  const sendTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  // Track hidden/focused state for document.title "(N)" unread prefix
  useEffect(() => {
    const updateHidden = () => {
      setTabHidden(document.visibilityState !== "visible" || !document.hasFocus());
    };
    document.addEventListener("visibilitychange", updateHidden);
    window.addEventListener("blur", updateHidden);
    window.addEventListener("focus", updateHidden);
    return () => {
      document.removeEventListener("visibilitychange", updateHidden);
      window.removeEventListener("blur", updateHidden);
      window.removeEventListener("focus", updateHidden);
    };
  }, []);

  const totalUnreadCount = useMemo(
    () =>
      Object.values(unreadByRoom).reduce(
        (sum, entry) => sum + (entry.unread || 0),
        0
      ),
    [unreadByRoom]
  );

  useEffect(() => {
    if (status === "unauthenticated") {
      document.title = "Sign in · PulseChat";
      return;
    }
    if (status === "authenticated") {
      const activeDm = dms.find((d) => d.id === currentRoomId);
      const room = rooms.find((r) => r.id === currentRoomId);
      const label = activeDm
        ? activeDm.peer.name
        : room
          ? room.isPrivate
            ? room.name
            : `#${room.name}`
          : `#${currentRoomId}`;
      const prefix =
        tabHidden && totalUnreadCount > 0 ? `(${totalUnreadCount}) ` : "";
      document.title = `${prefix}${label} · PulseChat`;
    }
  }, [status, currentRoomId, rooms, dms, tabHidden, totalUnreadCount]);

  useEffect(() => {
    if (status === "authenticated" && !initializedRoomRef.current) {
      initializedRoomRef.current = true;
      const startRoom = session?.user?.lastRoomId || "general";
      currentRoomRef.current = startRoom;
      setCurrentRoomId(startRoom);
    }
    if (status === "unauthenticated") {
      initializedRoomRef.current = false;
    }
  }, [status, session?.user?.lastRoomId]);

  useEffect(() => {
    const timers = sendTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.id) return;

    const userId = session.user.id;
    const socket = getSocket();

    const onConnect = () => {
      setConnected(true);
      setSocketId(socket.id);
      setAuthError(null);
      rejoinOnReconnect({
        socket,
        roomId: currentRoomRef.current,
        onFallbackToGeneral: (_failedRoomId, msg) => {
          currentRoomRef.current = "general";
          setCurrentRoomId("general");
          setMessages([]);
          setReadStates([]);
          setUnreadDividerMessageId(null);
          setHasMoreHistory(false);
          setNextHistoryCursor(null);
          setLoadingMoreHistory(false);
          setTypingUsers([]);
          setNotice(msg);
        },
        onError: (msg) => {
          setNotice(msg);
        },
      });
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onConnectError = (err: Error) => {
      setConnected(false);
      if (err.message === "Unauthorized") {
        setAuthError("Your session expired. Please sign in again.");
      }
    };

    const onServerConfig = (payload: ServerConfigPayload) => {
      setUploadsEnabled(Boolean(payload.uploadsEnabled));
    };

    const onRoomsList = (list: RoomSummary[]) => {
      setRooms(list);
    };

    const onDmList = (list: DmSummary[]) => {
      setDms(list);
    };

    const onDmUpdated = (updated: DmSummary) => {
      setDms((prev) => {
        const filtered = prev.filter((d) => d.id !== updated.id);
        const next = [updated, ...filtered];
        next.sort((a, b) => {
          const aMs = new Date(a.lastMessageAt ?? a.createdAt).getTime();
          const bMs = new Date(b.lastMessageAt ?? b.createdAt).getTime();
          return bMs - aMs;
        });
        return next;
      });
    };

    const onUserPresence = (payload: UserPresencePayload) => {
      setDms((prev) =>
        prev.map((d) =>
          d.peer.id === payload.userId
            ? { ...d, peer: { ...d.peer, online: payload.online } }
            : d
        )
      );
    };

    const onRoomCounts = (counts: RoomCounts) => {
      setRooms((prev) =>
        prev.map((room) =>
          room.id in counts ? { ...room, userCount: counts[room.id] } : room
        )
      );
    };

    const onUnreadCounts = (counts: RoomUnreadCount[]) => {
      const next: Record<string, RoomUnreadCount> = {};
      for (const c of counts) {
        next[c.roomId] = c;
      }
      setUnreadByRoom(next);
    };

    const onUnreadUpdate = (payload: UnreadUpdatePayload) => {
      setUnreadByRoom((prev) => {
        const curr = prev[payload.roomId] ?? {
          roomId: payload.roomId,
          unread: 0,
          mentions: 0,
        };
        const unread =
          payload.unread !== undefined
            ? payload.unread
            : Math.max(0, curr.unread + (payload.unreadDelta ?? 0));
        const mentions =
          payload.mentions !== undefined
            ? payload.mentions
            : Math.max(0, curr.mentions + (payload.mentionDelta ?? 0));
        return {
          ...prev,
          [payload.roomId]: { roomId: payload.roomId, unread, mentions },
        };
      });
    };

    const onRoomHistory = ({
      roomId,
      messages: history,
      hasMore,
      nextCursor,
      lastReadMessageId,
      readStates: initialReadStates,
    }: {
      roomId: string;
      messages: ChatMessage[];
      hasMore: boolean;
      nextCursor: string | null;
      lastReadMessageId?: string | null;
      readStates?: RoomReadState[];
    }) => {
      if (roomId === currentRoomRef.current) {
        const hadCachedForRoom = messagesRef.current.some(
          (m) => m.roomId === roomId
        );
        setMessages((prev) => {
          const prevForRoom = prev.filter((m) => m.roomId === roomId);
          if (prevForRoom.length === 0) {
            return history;
          }

          // Silent reconnect resync: preserve older already-loaded pages that predate
          // the latest history window, update overlapping messages in place, append new
          // server messages without duplicates, and keep pending/failed local messages.
          const historyById = new Map(history.map((m) => [m.id, m]));
          const historyClientIds = new Set(
            history.map((m) => m.clientId).filter(Boolean)
          );
          const firstHistoryMs = history[0]
            ? new Date(history[0].timestamp).getTime()
            : Infinity;

          const olderCached = prevForRoom.filter((m) => {
            if (m.deliveryStatus === "sending" || m.deliveryStatus === "failed") {
              return false;
            }
            if (historyById.has(m.id)) return false;
            if (m.clientId && historyClientIds.has(m.clientId)) return false;
            const ms = new Date(m.timestamp).getTime();
            return !Number.isNaN(ms) && ms < firstHistoryMs;
          });

          const pendingLocal = prevForRoom.filter(
            (m) =>
              (m.deliveryStatus === "failed" || m.deliveryStatus === "sending") &&
              !historyById.has(m.id) &&
              !(m.clientId && historyClientIds.has(m.clientId))
          );

          return [...olderCached, ...history, ...pendingLocal];
        });
        if (!hadCachedForRoom) {
          setHasMoreHistory(hasMore);
          setNextHistoryCursor(nextCursor);
          setUnreadDividerMessageId(
            findFirstUnreadMessageId(history, lastReadMessageId, userId)
          );
        }
        setLoadingMoreHistory(false);
        setLoadingHistory(false);
        setReadStates(initialReadStates ?? []);
      }
    };

    const onNewMessage = (msg: ChatMessage) => {
      if (msg.roomId === currentRoomRef.current) {
        setMessages((prev) => {
          if (msg.clientId) {
            const optimisticIdx = prev.findIndex(
              (m) => m.clientId === msg.clientId
            );
            if (optimisticIdx !== -1) {
              const copy = [...prev];
              copy[optimisticIdx] = { ...msg, deliveryStatus: "sent" };
              return copy;
            }
          }
          if (prev.some((m) => m.id === msg.id)) {
            return prev;
          }
          return [...prev, msg];
        });
      }

      // Opt-in browser Notification for mentions AND every DM message when tab is hidden
      const isDirectMessage = dmsRef.current.some((d) => d.id === msg.roomId);
      const isMention = Boolean(msg.mentionedUserIds?.includes(userId));
      if (
        msg.type === "message" &&
        msg.userId !== userId &&
        (isMention || isDirectMessage) &&
        typeof document !== "undefined" &&
        document.visibilityState !== "visible" &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          if (
            window.localStorage.getItem(MENTION_NOTIFICATIONS_STORAGE_KEY) ===
            "true"
          ) {
            const body =
              msg.content.length > 120
                ? `${msg.content.slice(0, 120)}…`
                : msg.content || "Sent an image";
            new Notification(
              isDirectMessage
                ? `${msg.sender}`
                : `${msg.sender} mentioned you`,
              { body }
            );
          }
        } catch {
          // Ignore Notification / storage errors
        }
      }
    };

    const onMessageUpdated = (payload: MessageUpdatedPayload) => {
      if (payload.roomId !== currentRoomRef.current) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.id
            ? {
              ...m,
              content: payload.content,
              editedAt: payload.editedAt,
              mentionedUserIds: payload.mentionedUserIds,
            }
            : m
        )
      );
    };

    const onMessageDeleted = (payload: MessageDeletedPayload) => {
      if (payload.roomId !== currentRoomRef.current) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === payload.id) {
            return {
              ...m,
              content: "",
              deletedAt: payload.deletedAt,
              mentionedUserIds: [],
              reactions: [],
              attachments: [],
            };
          }
          if (m.replyTo?.id === payload.id) {
            return {
              ...m,
              replyTo: {
                ...m.replyTo,
                snippet: "",
                deleted: true,
              },
            };
          }
          return m;
        })
      );
    };

    const onReactionUpdate = (payload: ReactionUpdatePayload) => {
      if (payload.roomId !== currentRoomRef.current) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId
            ? {
              ...m,
              reactions: applyReactionUpdate(
                m.reactions ?? [],
                payload,
                userId
              ),
            }
            : m
        )
      );
    };

    const onReadUpdate = (payload: ReadUpdatePayload) => {
      if (payload.roomId !== currentRoomRef.current) return;
      if (payload.userId === userId) return;
      setReadStates((prev) => {
        const idx = prev.findIndex((r) => r.userId === payload.userId);
        const updated: RoomReadState = {
          userId: payload.userId,
          username:
            payload.username ?? prev[idx]?.username ?? "Member",
          avatarColor:
            payload.avatarColor ?? prev[idx]?.avatarColor ?? "#6366f1",
          avatarImage:
            payload.avatarImage !== undefined
              ? payload.avatarImage
              : (prev[idx]?.avatarImage ?? null),
          avatarMode:
            payload.avatarMode ?? prev[idx]?.avatarMode ?? "PHOTO",
          lastReadMessageId: payload.lastReadMessageId,
          readAt: payload.readAt,
        };
        if (idx === -1) return [...prev, updated];
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      });
    };

    const onRoomUsers = (list: OnlineUser[]) => {
      setOnlineUsers(list);
      setLoadingUsers(false);
    };

    const onTypingUpdate = (list: TypingUser[]) => {
      setTypingUsers(list);
    };

    const onRoomDeleted = ({ roomId }: { roomId: string }) => {
      if (roomId === currentRoomRef.current) {
        currentRoomRef.current = "general";
        setCurrentRoomId("general");
        setMessages([]);
        setReadStates([]);
        setUnreadDividerMessageId(null);
        setHasMoreHistory(false);
        setNextHistoryCursor(null);
        setTypingUsers([]);
        setNotice(`Room #${roomId} was deleted. Switched to #general.`);
        socket.emit("join_room", { roomId: "general" });
      }
    };

    const onRateLimited = (payload: RateLimitedPayload) => {
      setNotice(payload.message);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("server_config", onServerConfig);
    socket.on("rooms_list", onRoomsList);
    socket.on("dm_list", onDmList);
    socket.on("dm_updated", onDmUpdated);
    socket.on("user_presence", onUserPresence);
    socket.on("room_counts", onRoomCounts);
    socket.on("unread_counts", onUnreadCounts);
    socket.on("unread_update", onUnreadUpdate);
    socket.on("room_history", onRoomHistory);
    socket.on("new_message", onNewMessage);
    socket.on("message_updated", onMessageUpdated);
    socket.on("message_deleted", onMessageDeleted);
    socket.on("reaction_update", onReactionUpdate);
    socket.on("read_update", onReadUpdate);
    socket.on("room_users", onRoomUsers);
    socket.on("typing_update", onTypingUpdate);
    socket.on("room_deleted", onRoomDeleted);
    socket.on("rate_limited", onRateLimited);

    if (!socket.connected) {
      socket.connect();
    } else {
      onConnect();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("server_config", onServerConfig);
      socket.off("rooms_list", onRoomsList);
      socket.off("dm_list", onDmList);
      socket.off("dm_updated", onDmUpdated);
      socket.off("user_presence", onUserPresence);
      socket.off("room_counts", onRoomCounts);
      socket.off("unread_counts", onUnreadCounts);
      socket.off("unread_update", onUnreadUpdate);
      socket.off("room_history", onRoomHistory);
      socket.off("new_message", onNewMessage);
      socket.off("message_updated", onMessageUpdated);
      socket.off("message_deleted", onMessageDeleted);
      socket.off("reaction_update", onReactionUpdate);
      socket.off("read_update", onReadUpdate);
      socket.off("room_users", onRoomUsers);
      socket.off("typing_update", onTypingUpdate);
      socket.off("room_deleted", onRoomDeleted);
      socket.off("rate_limited", onRateLimited);
    };
  }, [status, session?.user?.id]);

  const onRoomOptimisticSwitch = useCallback((targetId: string) => {
    setCurrentRoomId(targetId);
    setMessages([]);
    setReadStates([]);
    setUnreadDividerMessageId(null);
    setSearchedMembers([]);
    setHasMoreHistory(false);
    setNextHistoryCursor(null);
    setLoadingMoreHistory(false);
    setLoadingHistory(true);
    setTypingUsers([]);
  }, []);

  const onRoomRevert = useCallback((prevId: string) => {
    setCurrentRoomId(prevId);
    setLoadingHistory(false);
  }, []);

  const {
    handleSwitchRoom,
    handleCreateRoom,
    handleEditRoom,
    handleDeleteRoom,
  } = useRoomActions({
    currentRoomId,
    currentRoomRef,
    onRoomOptimisticSwitch,
    onRoomRevert,
    onNotice: setNotice,
  });

  const handleUpdateProfile = useCallback(
    async (
      name: string,
      color: string,
      nextAvatarMode?: AvatarMode,
      nextReadReceipts?: boolean
    ): Promise<string | null> => {
      const parsed = updateProfileSchema.safeParse({
        name,
        avatarColor: color,
        ...(nextAvatarMode ? { avatarMode: nextAvatarMode } : {}),
        ...(nextReadReceipts !== undefined
          ? { readReceipts: nextReadReceipts }
          : {}),
      });
      if (!parsed.success) {
        return formatZodError(parsed.error);
      }

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        return data.error || "Could not update profile.";
      }

      await updateSession();
      const socket = getSocket();
      socket.disconnect();
      setTimeout(() => socket.connect(), PROFILE_RECONNECT_DELAY_MS);
      return null;
    },
    [updateSession]
  );

  const emitMessageWithTracking = useCallback(
    (
      content: string,
      mentionedUserIds: string[] | undefined,
      clientId: string,
      replyToId?: string,
      attachmentIds?: string[]
    ) => {
      const parsed = sendMessageSchema.safeParse({
        content,
        clientId,
        ...(mentionedUserIds && mentionedUserIds.length > 0
          ? { mentionedUserIds }
          : {}),
        ...(replyToId ? { replyToId } : {}),
        ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
      });
      if (!parsed.success) {
        setNotice(formatZodError(parsed.error));
        return;
      }

      const existingTimer = sendTimersRef.current.get(clientId);
      if (existingTimer) clearTimeout(existingTimer);

      const timeout = setTimeout(() => {
        sendTimersRef.current.delete(clientId);
        setMessages((prev) =>
          prev.map((m) =>
            m.clientId === clientId && m.deliveryStatus === "sending"
              ? { ...m, deliveryStatus: "failed" }
              : m
          )
        );
      }, SEND_ACK_TIMEOUT_MS);
      sendTimersRef.current.set(clientId, timeout);

      const socket = getSocket();
      socket.emit("send_message", parsed.data, (res) => {
        const timer = sendTimersRef.current.get(clientId);
        if (timer) {
          clearTimeout(timer);
          sendTimersRef.current.delete(clientId);
        }

        if (res?.ok && res.message) {
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.clientId === clientId);
            if (idx === -1) return prev;
            const copy = [...prev];
            copy[idx] = { ...res.message!, deliveryStatus: "sent" };
            return copy;
          });
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientId === clientId ? { ...m, deliveryStatus: "failed" } : m
            )
          );
          if (res?.error) {
            setNotice(res.error);
          }
        }
      });
    },
    []
  );

  const handleSendMessage = useCallback(
    (
      content: string,
      mentionedUserIds?: string[],
      replyToId?: string,
      attachmentIds?: string[]
    ) => {
      if (!currentUser?.id) return;
      const clientId = makeClientId();
      setMessages((prev) => {
        const replyTarget = replyToId
          ? prev.find((m) => m.id === replyToId)
          : undefined;
        const optimistic: ChatMessage = {
          id: `optimistic-${clientId}`,
          type: "message",
          sender: username,
          senderId: socketId,
          userId: currentUser.id,
          clientId,
          avatarColor,
          avatarImage: currentUser.image ?? null,
          avatarMode,
          mentionedUserIds,
          deliveryStatus: "sending",
          content,
          roomId: currentRoomRef.current,
          timestamp: new Date().toISOString(),
          replyToId: replyToId ?? null,
          replyTo: replyTarget
            ? {
              id: replyTarget.id,
              senderName: replyTarget.sender,
              snippet: replyTarget.content
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, REPLY_SNIPPET_MAX_LENGTH),
            }
            : null,
          reactions: [],
          attachments: [],
        };
        return [...prev, optimistic];
      });
      emitMessageWithTracking(
        content,
        mentionedUserIds,
        clientId,
        replyToId,
        attachmentIds
      );
    },
    [
      currentUser?.id,
      currentUser?.image,
      username,
      socketId,
      avatarColor,
      avatarMode,
      emitMessageWithTracking,
    ]
  );

  const handleRetryMessage = useCallback(
    (failedMsg: ChatMessage) => {
      const clientId = failedMsg.clientId || makeClientId();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === failedMsg.id || (m.clientId && m.clientId === clientId)
            ? { ...m, clientId, deliveryStatus: "sending" }
            : m
        )
      );
      emitMessageWithTracking(
        failedMsg.content,
        failedMsg.mentionedUserIds,
        clientId,
        failedMsg.replyToId ?? undefined
      );
    },
    [emitMessageWithTracking]
  );

  const handleEditMessage = useCallback(
    (
      messageId: string,
      content: string,
      mentionedUserIds?: string[]
    ): Promise<string | null> => {
      return new Promise((resolve) => {
        getSocket().emit(
          "edit_message",
          {
            messageId,
            content,
            ...(mentionedUserIds ? { mentionedUserIds } : {}),
          },
          (res) => {
            if (res?.ok) {
              resolve(null);
            } else {
              resolve(res?.error || "Could not edit message.");
            }
          }
        );
      });
    },
    []
  );

  const handleDeleteMessage = useCallback(
    (messageId: string): Promise<string | null> => {
      return new Promise((resolve) => {
        getSocket().emit("delete_message", { messageId }, (res) => {
          if (res?.ok) {
            resolve(null);
          } else {
            resolve(res?.error || "Could not delete message.");
          }
        });
      });
    },
    []
  );

  const handleToggleReaction = useCallback(
    (messageId: string, emoji: string) => {
      const parsed = toggleReactionSchema.safeParse({ messageId, emoji });
      if (!parsed.success) {
        setNotice(formatZodError(parsed.error));
        return;
      }

      let previousReactions: ReactionSummary[] | undefined;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          previousReactions = m.reactions ?? [];
          return {
            ...m,
            reactions: applyOptimisticReaction(previousReactions, emoji),
          };
        })
      );

      getSocket().emit("toggle_reaction", parsed.data, (res) => {
        if (!res?.ok) {
          if (previousReactions !== undefined) {
            const rollback = previousReactions;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === messageId ? { ...m, reactions: rollback } : m
              )
            );
          }
          if (res?.error) {
            setNotice(res.error);
          }
        }
      });
    },
    []
  );

  const handleSearchUsers = useCallback(
    (
      query: string
    ): Promise<{ ok: boolean; users?: DmUserSummary[]; error?: string }> => {
      return new Promise((resolve) => {
        getSocket().emit("search_users", { query }, (res) => {
          resolve(res ?? { ok: false, error: "Could not search users." });
        });
      });
    },
    []
  );

  const handleStartDm = useCallback(
    (userId: string): Promise<string | null> => {
      return new Promise((resolve) => {
        getSocket().emit("start_dm", { userId }, (res) => {
          if (res?.ok && res.dm) {
            setDms((prev) => {
              const filtered = prev.filter((d) => d.id !== res.dm!.id);
              return [res.dm!, ...filtered];
            });
            handleSwitchRoom(res.dm.id);
            resolve(null);
          } else {
            resolve(res?.error || "Cannot start this conversation.");
          }
        });
      });
    },
    [handleSwitchRoom]
  );

  const handleHideDm = useCallback(
    (roomId: string): Promise<string | null> => {
      return new Promise((resolve) => {
        getSocket().emit("hide_dm", { roomId }, (res) => {
          if (res?.ok) {
            setDms((prev) => prev.filter((d) => d.id !== roomId));
            if (currentRoomRef.current === roomId) {
              handleSwitchRoom("general");
            }
            resolve(null);
          } else {
            const err = res?.error || "Could not hide conversation.";
            setNotice(err);
            resolve(err);
          }
        });
      });
    },
    [handleSwitchRoom]
  );

  const handleSearchMembers = useCallback((query: string) => {
    const roomId = currentRoomRef.current;
    getSocket().emit(
      "room_members",
      { roomId, query, limit: MAX_ROOM_MEMBERS_QUERY_LIMIT },
      (res) => {
        if (roomId !== currentRoomRef.current) return;
        if (res?.ok && res.members) {
          setSearchedMembers(res.members);
        }
      }
    );
  }, []);

  const handleMarkRead = useCallback((roomId: string, messageId: string) => {
    getSocket().emit("mark_read", { roomId, messageId });
    setUnreadByRoom((prev) => ({
      ...prev,
      [roomId]: { roomId, unread: 0, mentions: 0 },
    }));
  }, []);

  const handleMarkAllRead = useCallback(() => {
    getSocket().emit("mark_all_read", {});
    setUnreadByRoom((prev) => {
      const next: Record<string, RoomUnreadCount> = {};
      for (const key of Object.keys(prev)) {
        next[key] = { roomId: key, unread: 0, mentions: 0 };
      }
      return next;
    });
  }, []);

  const handleLoadMoreHistory = useCallback(() => {
    if (!hasMoreHistory || !nextHistoryCursor || loadingMoreHistory) return;
    const roomId = currentRoomRef.current;
    setLoadingMoreHistory(true);
    const socket = getSocket();
    socket.emit(
      "load_more_history",
      { roomId, cursor: nextHistoryCursor },
      (res) => {
        if (roomId !== currentRoomRef.current) return;
        setLoadingMoreHistory(false);
        if (res?.ok && res.messages) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const older = res.messages!.filter((m) => !existingIds.has(m.id));
            return [...older, ...prev];
          });
          setHasMoreHistory(Boolean(res.hasMore));
          setNextHistoryCursor(res.nextCursor ?? null);
        } else if (res?.error) {
          setNotice(res.error);
        }
      }
    );
  }, [hasMoreHistory, nextHistoryCursor, loadingMoreHistory]);

  const handleTypingStart = useCallback(() => {
    getSocket().emit("typing_start");
  }, []);

  const handleTypingStop = useCallback(() => {
    getSocket().emit("typing_stop");
  }, []);

  const handleLeave = useCallback(() => {
    getSocket().disconnect();
    void signOut({ callbackUrl: "/" });
  }, []);

  if (status === "loading") {
    return <WorkspaceSkeleton />;
  }

  if (status !== "authenticated" || !currentUser?.id) {
    return <JoinScreen error={authError} />;
  }

  return (
    <ChatWorkspace
      currentUserId={currentUser.id}
      username={username}
      avatarColor={avatarColor}
      avatarImage={currentUser.image ?? null}
      avatarMode={avatarMode}
      readReceipts={readReceipts}
      socketId={socketId}
      connected={connected}
      uploadsEnabled={uploadsEnabled}
      currentRoomId={currentRoomId}
      rooms={rooms}
      dms={dms}
      unreadByRoom={unreadByRoom}
      unreadDividerMessageId={unreadDividerMessageId}
      readStates={readStates}
      mentionCandidates={searchedMembers}
      messages={messages}
      hasMoreHistory={hasMoreHistory}
      loadingMoreHistory={loadingMoreHistory}
      loadingHistory={loadingHistory}
      loadingUsers={loadingUsers}
      onlineUsers={onlineUsers}
      typingUsers={typingUsers}
      notice={notice}
      onDismissNotice={() => setNotice(null)}
      onSwitchRoom={handleSwitchRoom}
      onCreateRoom={handleCreateRoom}
      onEditRoom={handleEditRoom}
      onDeleteRoom={handleDeleteRoom}
      onSearchUsers={handleSearchUsers}
      onStartDm={handleStartDm}
      onHideDm={handleHideDm}
      onUpdateProfile={handleUpdateProfile}
      onSendMessage={handleSendMessage}
      onRetryMessage={handleRetryMessage}
      onEditMessage={handleEditMessage}
      onDeleteMessage={handleDeleteMessage}
      onToggleReaction={handleToggleReaction}
      onSearchMembers={handleSearchMembers}
      onMarkRead={handleMarkRead}
      onMarkAllRead={handleMarkAllRead}
      onClearUnreadDivider={() => setUnreadDividerMessageId(null)}
      onLoadMoreHistory={handleLoadMoreHistory}
      onTypingStart={handleTypingStart}
      onTypingStop={handleTypingStop}
      onLeave={handleLeave}
    />
  );
}
