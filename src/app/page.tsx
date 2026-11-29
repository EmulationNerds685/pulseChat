"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { getSocket } from "@/lib/socket";
import { rejoinOnReconnect, switchRoomWithAck } from "@/lib/chatActions";
import JoinScreen from "@/components/JoinScreen";
import ChatWorkspace from "@/components/ChatWorkspace";
import type {
  ChatMessage,
  OnlineUser,
  RateLimitedPayload,
  RoomCounts,
  RoomSummary,
  TypingUser,
} from "@/types/chat";
import {
  createRoomSchema,
  deleteRoomSchema,
  editRoomSchema,
  formatZodError,
  sendMessageSchema,
  updateProfileSchema,
} from "@/types/schemas";

export default function HomePage() {
  const { data: session, status, update: updateSession } = useSession();

  const [connected, setConnected] = useState(false);
  const [socketId, setSocketId] = useState<string | undefined>(undefined);
  const [currentRoomId, setCurrentRoomId] = useState("general");
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [nextHistoryCursor, setNextHistoryCursor] = useState<string | null>(
    null
  );
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const currentUser = session?.user;
  const username =
    currentUser?.name?.trim() ||
    currentUser?.email?.split("@")[0] ||
    "User";
  const avatarColor = currentUser?.avatarColor || "#6366f1";
  const initialRoom = currentUser?.lastRoomId || "general";

  const currentRoomRef = useRef(initialRoom);
  const initializedRoomRef = useRef(false);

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
    if (status !== "authenticated" || !session?.user?.id) return;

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

    const onRoomsList = (list: RoomSummary[]) => {
      setRooms(list);
    };

    const onRoomCounts = (counts: RoomCounts) => {
      setRooms((prev) =>
        prev.map((room) =>
          room.id in counts ? { ...room, userCount: counts[room.id] } : room
        )
      );
    };

    const onRoomHistory = ({
      roomId,
      messages: history,
      hasMore,
      nextCursor,
    }: {
      roomId: string;
      messages: ChatMessage[];
      hasMore: boolean;
      nextCursor: string | null;
    }) => {
      if (roomId === currentRoomRef.current) {
        setMessages(history);
        setHasMoreHistory(hasMore);
        setNextHistoryCursor(nextCursor);
        setLoadingMoreHistory(false);
      }
    };

    const onNewMessage = (msg: ChatMessage) => {
      if (msg.roomId === currentRoomRef.current) {
        setMessages((prev) => [...prev, msg]);
      }
    };

    const onRoomUsers = (list: OnlineUser[]) => {
      setOnlineUsers(list);
    };

    const onTypingUpdate = (list: TypingUser[]) => {
      setTypingUsers(list);
    };

    const onRoomDeleted = ({ roomId }: { roomId: string }) => {
      if (roomId === currentRoomRef.current) {
        currentRoomRef.current = "general";
        setCurrentRoomId("general");
        setMessages([]);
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
    socket.on("rooms_list", onRoomsList);
    socket.on("room_counts", onRoomCounts);
    socket.on("room_history", onRoomHistory);
    socket.on("new_message", onNewMessage);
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
      socket.off("rooms_list", onRoomsList);
      socket.off("room_counts", onRoomCounts);
      socket.off("room_history", onRoomHistory);
      socket.off("new_message", onNewMessage);
      socket.off("room_users", onRoomUsers);
      socket.off("typing_update", onTypingUpdate);
      socket.off("room_deleted", onRoomDeleted);
      socket.off("rate_limited", onRateLimited);
    };
  }, [status, session?.user?.id]);

  const handleSwitchRoom = useCallback(
    (roomId: string) => {
      if (roomId === currentRoomId) return;
      const socket = getSocket();
      const previousRoomId = currentRoomId;
      setNotice(null);
      switchRoomWithAck({
        socket,
        previousRoomId,
        targetRoomId: roomId,
        onOptimisticSwitch: (targetId) => {
          currentRoomRef.current = targetId;
          setCurrentRoomId(targetId);
          setMessages([]);
          setHasMoreHistory(false);
          setNextHistoryCursor(null);
          setLoadingMoreHistory(false);
          setTypingUsers([]);
        },
        onRevert: (prevId) => {
          currentRoomRef.current = prevId;
          setCurrentRoomId(prevId);
        },
        onError: (msg) => {
          setNotice(msg);
        },
      });
    },
    [currentRoomId]
  );

  const handleCreateRoom = useCallback(
    (
      name: string,
      description: string,
      isPrivate: boolean
    ): Promise<string | null> => {
      const parsed = createRoomSchema.safeParse({
        name,
        description,
        isPrivate,
      });
      if (!parsed.success) {
        return Promise.resolve(formatZodError(parsed.error));
      }
      return new Promise((resolve) => {
        const socket = getSocket();
        socket.emit("create_room", parsed.data, (res) => {
          if (res?.ok && res.room) {
            handleSwitchRoom(res.room.id);
            resolve(null);
          } else {
            resolve(res?.error || "Could not create room.");
          }
        });
      });
    },
    [handleSwitchRoom]
  );

  const handleEditRoom = useCallback(
    (
      roomId: string,
      updates: { name?: string; description?: string; isPrivate?: boolean }
    ): Promise<string | null> => {
      const parsed = editRoomSchema.safeParse({ roomId, ...updates });
      if (!parsed.success) {
        return Promise.resolve(formatZodError(parsed.error));
      }
      return new Promise((resolve) => {
        getSocket().emit("edit_room", parsed.data, (res) => {
          if (res?.ok) {
            resolve(null);
          } else {
            resolve(res?.error || "Could not update room.");
          }
        });
      });
    },
    []
  );

  const handleDeleteRoom = useCallback(
    (roomId: string): Promise<string | null> => {
      const parsed = deleteRoomSchema.safeParse({ roomId });
      if (!parsed.success) {
        return Promise.resolve(formatZodError(parsed.error));
      }
      return new Promise((resolve) => {
        getSocket().emit("delete_room", parsed.data, (res) => {
          if (res?.ok) {
            resolve(null);
          } else {
            resolve(res?.error || "Could not delete room.");
          }
        });
      });
    },
    []
  );

  const handleUpdateProfile = useCallback(
    async (name: string, color: string): Promise<string | null> => {
      const parsed = updateProfileSchema.safeParse({
        name,
        avatarColor: color,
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
      // Reconnect socket so handshake refreshes socket.data.user
      const socket = getSocket();
      socket.disconnect();
      setTimeout(() => socket.connect(), 100);
      return null;
    },
    [updateSession]
  );

  const handleSendMessage = useCallback((content: string) => {
    const parsed = sendMessageSchema.safeParse({ content });
    if (!parsed.success) {
      setNotice(formatZodError(parsed.error));
      return;
    }
    const socket = getSocket();
    socket.emit("send_message", parsed.data, (res) => {
      if (res && !res.ok && res.error) {
        setNotice(res.error);
      }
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
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        Loading session…
      </div>
    );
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
      socketId={socketId}
      connected={connected}
      currentRoomId={currentRoomId}
      rooms={rooms}
      messages={messages}
      hasMoreHistory={hasMoreHistory}
      loadingMoreHistory={loadingMoreHistory}
      onlineUsers={onlineUsers}
      typingUsers={typingUsers}
      notice={notice}
      onDismissNotice={() => setNotice(null)}
      onSwitchRoom={handleSwitchRoom}
      onCreateRoom={handleCreateRoom}
      onEditRoom={handleEditRoom}
      onDeleteRoom={handleDeleteRoom}
      onUpdateProfile={handleUpdateProfile}
      onSendMessage={handleSendMessage}
      onLoadMoreHistory={handleLoadMoreHistory}
      onTypingStart={handleTypingStart}
      onTypingStop={handleTypingStop}
      onLeave={handleLeave}
    />
  );
}
