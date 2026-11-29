"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Hash,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Settings,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { AVATAR_COLORS } from "@/components/JoinScreen";
import type {
  ChatMessage,
  OnlineUser,
  RoomSummary,
  TypingUser,
} from "@/types/chat";

interface ChatWorkspaceProps {
  currentUserId: string;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  socketId: string | undefined;
  connected: boolean;
  currentRoomId: string;
  rooms: RoomSummary[];
  messages: ChatMessage[];
  hasMoreHistory?: boolean;
  loadingMoreHistory?: boolean;
  onlineUsers: OnlineUser[];
  typingUsers: TypingUser[];
  notice?: string | null;
  onDismissNotice?: () => void;
  onSwitchRoom: (roomId: string) => void;
  onCreateRoom: (
    name: string,
    description: string,
    isPrivate: boolean
  ) => Promise<string | null>;
  onEditRoom?: (
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ) => Promise<string | null>;
  onDeleteRoom?: (roomId: string) => Promise<string | null>;
  onUpdateProfile?: (name: string, avatarColor: string) => Promise<string | null>;
  onSendMessage: (content: string) => void;
  onLoadMoreHistory?: () => void;
  onTypingStart: () => void;
  onTypingStop: () => void;
  onLeave: () => void;
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function UserAvatar({
  name,
  color,
  image,
  size = 32,
  textClass = "text-xs",
}: {
  name: string;
  color: string;
  image?: string | null;
  size?: number;
  textClass?: string;
}) {
  if (image) {
    return (
      <Image
        src={image}
        alt={name}
        width={size}
        height={size}
        className="rounded-full object-cover shrink-0 shadow-sm"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className={`rounded-full shrink-0 flex items-center justify-center ${textClass} font-bold text-white shadow-sm`}
      style={{ backgroundColor: color, width: size, height: size }}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}

export default function ChatWorkspace({
  currentUserId,
  username,
  avatarColor,
  avatarImage,
  socketId,
  connected,
  currentRoomId,
  rooms,
  messages,
  hasMoreHistory = false,
  loadingMoreHistory = false,
  onlineUsers,
  typingUsers,
  notice,
  onDismissNotice,
  onSwitchRoom,
  onCreateRoom,
  onEditRoom,
  onDeleteRoom,
  onUpdateProfile,
  onSendMessage,
  onLoadMoreHistory,
  onTypingStart,
  onTypingStop,
  onLeave,
}: ChatWorkspaceProps) {
  const [draft, setDraft] = useState("");
  const [showRoomsDrawer, setShowRoomsDrawer] = useState(false);
  const [showUsersDrawer, setShowUsersDrawer] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomDesc, setNewRoomDesc] = useState("");
  const [newRoomPrivate, setNewRoomPrivate] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  const [editingRoom, setEditingRoom] = useState(false);
  const [editRoomName, setEditRoomName] = useState("");
  const [editRoomDesc, setEditRoomDesc] = useState("");
  const [editRoomPrivate, setEditRoomPrivate] = useState(false);
  const [editRoomError, setEditRoomError] = useState<string | null>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(username);
  const [profileColor, setProfileColor] = useState(avatarColor);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const prevScrollSnapshotRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
    firstMessageId: string | undefined;
  } | null>(null);
  const lastMessageIdRef = useRef<string | undefined>(undefined);

  const activeRoom = rooms.find((r) => r.id === currentRoomId);
  const otherTyping = typingUsers.filter((u) => u.id !== socketId);

  // Preserve scroll position when older history is prepended at the top
  useLayoutEffect(() => {
    const feed = feedRef.current;
    const snapshot = prevScrollSnapshotRef.current;
    const firstId = messages[0]?.id;

    if (
      feed &&
      snapshot &&
      firstId &&
      snapshot.firstMessageId &&
      firstId !== snapshot.firstMessageId
    ) {
      const heightDelta = feed.scrollHeight - snapshot.scrollHeight;
      feed.scrollTop = snapshot.scrollTop + heightDelta;
      prevScrollSnapshotRef.current = null;
      return;
    }

    const latestId = messages[messages.length - 1]?.id;
    if (latestId && latestId !== lastMessageIdRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    lastMessageIdRef.current = latestId;
  }, [messages]);

  useEffect(() => {
    if (otherTyping.length > 0) {
      const feed = feedRef.current;
      if (
        feed &&
        feed.scrollHeight - feed.scrollTop - feed.clientHeight < 120
      ) {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }
  }, [otherTyping.length]);

  const handleFeedScroll = () => {
    const feed = feedRef.current;
    if (
      !feed ||
      !onLoadMoreHistory ||
      !hasMoreHistory ||
      loadingMoreHistory
    ) {
      return;
    }
    if (feed.scrollTop < 80) {
      prevScrollSnapshotRef.current = {
        scrollHeight: feed.scrollHeight,
        scrollTop: feed.scrollTop,
        firstMessageId: messages[0]?.id,
      };
      onLoadMoreHistory();
    }
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingStop();
      }
    };
  }, [currentRoomId, onTypingStop]);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (value.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        onTypingStart();
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        isTypingRef.current = false;
        onTypingStop();
      }, 1500);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingStop();
    }
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || !connected) return;
    onSendMessage(trimmed);
    setDraft("");
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingStop();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomError(null);
    const err = await onCreateRoom(newRoomName, newRoomDesc, newRoomPrivate);
    if (err) {
      setRoomError(err);
    } else {
      setNewRoomName("");
      setNewRoomDesc("");
      setNewRoomPrivate(false);
      setCreatingRoom(false);
    }
  };

  const isRoomOwner = Boolean(
    activeRoom?.ownerId && activeRoom.ownerId === currentUserId
  );

  const openEditRoom = () => {
    if (!activeRoom) return;
    setEditRoomName(activeRoom.name);
    setEditRoomDesc(activeRoom.description);
    setEditRoomPrivate(activeRoom.isPrivate);
    setEditRoomError(null);
    setEditingRoom(true);
  };

  const handleEditRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !onEditRoom) return;
    setEditRoomError(null);
    const err = await onEditRoom(activeRoom.id, {
      name: editRoomName,
      description: editRoomDesc,
      isPrivate: editRoomPrivate,
    });
    if (err) {
      setEditRoomError(err);
    } else {
      setEditingRoom(false);
    }
  };

  const handleDeleteCurrentRoom = async () => {
    if (!activeRoom || !onDeleteRoom) return;
    const err = await onDeleteRoom(activeRoom.id);
    if (err) {
      setEditRoomError(err);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile) return;
    setProfileError(null);
    setSavingProfile(true);
    const err = await onUpdateProfile(profileName, profileColor);
    setSavingProfile(false);
    if (err) {
      setProfileError(err);
    } else {
      setEditingProfile(false);
    }
  };

  const typingText =
    otherTyping.length === 1
      ? `${otherTyping[0].username} is typing…`
      : otherTyping.length === 2
        ? `${otherTyping[0].username} and ${otherTyping[1].username} are typing…`
        : otherTyping.length > 2
          ? `${otherTyping[0].username} and ${otherTyping.length - 1} others are typing…`
          : null;

  return (
    <div className="h-screen flex bg-zinc-950 text-zinc-100 overflow-hidden">
      {/* Mobile overlay */}
      {(showRoomsDrawer || showUsersDrawer) && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => {
            setShowRoomsDrawer(false);
            setShowUsersDrawer(false);
          }}
        />
      )}

      {/* Left Sidebar: Rooms */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-zinc-900 border-r border-zinc-800/80 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${showRoomsDrawer ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {/* Brand header */}
        <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <MessageSquare className="h-4 w-4" />
            </div>
            <span className="font-semibold tracking-tight text-zinc-50">
              PulseChat
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowRoomsDrawer(false)}
            className="lg:hidden p-1 text-zinc-400 hover:text-zinc-200"
            aria-label="Close rooms menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Rooms list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <div>
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Channels
              </span>
              <button
                type="button"
                onClick={() => {
                  setCreatingRoom((v) => !v);
                  setRoomError(null);
                }}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
                title="Create room"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {creatingRoom && (
              <form
                onSubmit={handleCreateRoomSubmit}
                className="mb-3 rounded-xl border border-zinc-800 bg-zinc-950/90 p-2.5 space-y-2"
              >
                <input
                  type="text"
                  maxLength={24}
                  autoFocus
                  required
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="room-name"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={newRoomDesc}
                  onChange={(e) => setNewRoomDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
                <label className="flex items-center gap-2 text-xs text-zinc-400 px-0.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRoomPrivate}
                    onChange={(e) => setNewRoomPrivate(e.target.checked)}
                    className="rounded border-zinc-700 bg-zinc-900 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Private room (members only)</span>
                </label>
                {roomError && (
                  <p className="text-[11px] text-rose-400">{roomError}</p>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreatingRoom(false)}
                    className="px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            <nav className="space-y-0.5">
              {rooms.map((room) => {
                const isActive = room.id === currentRoomId;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      onSwitchRoom(room.id);
                      setShowRoomsDrawer(false);
                    }}
                    className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition cursor-pointer ${isActive
                      ? "bg-indigo-600/20 text-indigo-200 font-medium"
                      : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
                      }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {room.isPrivate ? (
                        <Lock
                          className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-indigo-400" : "text-zinc-500"
                            }`}
                        />
                      ) : (
                        <Hash
                          className={`h-4 w-4 shrink-0 ${isActive ? "text-indigo-400" : "text-zinc-500"
                            }`}
                        />
                      )}
                      <span className="truncate">{room.name}</span>
                    </span>
                    {room.userCount > 0 && (
                      <span
                        className={`text-xs rounded-full px-1.5 py-0.5 ${isActive
                          ? "bg-indigo-500/30 text-indigo-200"
                          : "bg-zinc-800 text-zinc-400"
                          }`}
                      >
                        {room.userCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Current User Footer */}
        <div className="p-3 border-t border-zinc-800/80 bg-zinc-900/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <UserAvatar
                name={username}
                color={avatarColor}
                image={avatarImage}
                size={32}
              />
              <span
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-zinc-900 ${connected ? "bg-emerald-500" : "bg-amber-500"
                  }`}
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-100 truncate">
                {username}
              </p>
              <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                {connected ? (
                  <>
                    <Wifi className="h-2.5 w-2.5 text-emerald-400" /> Connected
                  </>
                ) : (
                  <>
                    <WifiOff className="h-2.5 w-2.5 text-amber-400" />{" "}
                    Reconnecting…
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onUpdateProfile && (
              <button
                type="button"
                onClick={() => {
                  setProfileName(username);
                  setProfileColor(avatarColor);
                  setProfileError(null);
                  setEditingProfile((v) => !v);
                }}
                title="Edit profile"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onLeave}
              title="Sign out"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {editingProfile && (
          <form
            onSubmit={handleProfileSubmit}
            className="p-3 border-t border-zinc-800/80 bg-zinc-950/90 space-y-2.5"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Profile Settings
            </div>
            <input
              type="text"
              maxLength={24}
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setProfileColor(color)}
                  aria-label={`Select color ${color}`}
                  className={`h-5 w-5 rounded-full transition-transform cursor-pointer ${profileColor === color
                    ? "scale-110 ring-2 ring-white ring-offset-1 ring-offset-zinc-950"
                    : "opacity-75 hover:opacity-100"
                    }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            {profileError && (
              <p className="text-[11px] text-rose-400">{profileError}</p>
            )}
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
              >
                {savingProfile ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        )}
      </aside>

      {/* Main Chat Panel */}
      <main className="flex-1 flex flex-col min-w-0 bg-zinc-950">
        {/* Room Header */}
        <header className="h-14 px-4 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setShowRoomsDrawer(true)}
              className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
              aria-label="Open channels"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Hash className="h-4 w-4 text-indigo-400 shrink-0" />
                <h2 className="font-semibold text-zinc-50 truncate">
                  {activeRoom?.name || currentRoomId}
                </h2>
              </div>
              {activeRoom?.description && (
                <p className="text-xs text-zinc-400 truncate">
                  {activeRoom.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isRoomOwner && onEditRoom && (
              <button
                type="button"
                onClick={openEditRoom}
                title="Edit room"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {isRoomOwner && onDeleteRoom && (
              <button
                type="button"
                onClick={handleDeleteCurrentRoom}
                title="Delete room"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowUsersDrawer((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition cursor-pointer xl:hidden"
            >
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              <span>{onlineUsers.length}</span>
            </button>
          </div>
        </header>

        {editingRoom && activeRoom && (
          <form
            onSubmit={handleEditRoomSubmit}
            className="mx-4 mt-3 rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                Edit #{activeRoom.id}
              </span>
              <button
                type="button"
                onClick={() => setEditingRoom(false)}
                className="p-0.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={24}
                required
                value={editRoomName}
                onChange={(e) => setEditRoomName(e.target.value)}
                placeholder="Room name"
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                maxLength={80}
                value={editRoomDesc}
                onChange={(e) => setEditRoomDesc(e.target.value)}
                placeholder="Description"
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={editRoomPrivate}
                onChange={(e) => setEditRoomPrivate(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-950 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Private room (members only)</span>
            </label>
            {editRoomError && (
              <p className="text-xs text-rose-400">{editRoomError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRoom(false)}
                className="px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1 text-xs font-medium text-white cursor-pointer"
              >
                Save changes
              </button>
            </div>
          </form>
        )}

        {notice && (
          <div
            role="status"
            className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200"
          >
            <span>{notice}</span>
            {onDismissNotice && (
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Dismiss notice"
                className="p-0.5 text-amber-300/80 hover:text-amber-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="flex-1 overflow-y-auto px-4 py-5 space-y-3"
        >
          {hasMoreHistory && (
            <div className="flex justify-center pb-2">
              <button
                type="button"
                disabled={loadingMoreHistory}
                onClick={() => {
                  const feed = feedRef.current;
                  if (feed) {
                    prevScrollSnapshotRef.current = {
                      scrollHeight: feed.scrollHeight,
                      scrollTop: feed.scrollTop,
                      firstMessageId: messages[0]?.id,
                    };
                  }
                  onLoadMoreHistory?.();
                }}
                className="rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                {loadingMoreHistory
                  ? "Loading older messages…"
                  : "Load older messages"}
              </button>
            </div>
          )}
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <div className="h-12 w-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-indigo-400 mb-3">
                <Hash className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold text-zinc-200">
                Welcome to #{activeRoom?.name || currentRoomId}
              </h3>
              <p className="text-sm text-zinc-500 mt-1 max-w-sm">
                This is the beginning of the conversation. Send a message below
                to get started!
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.type === "system") {
                return (
                  <div key={msg.id} className="flex justify-center py-1">
                    <span className="inline-flex items-center gap-2 rounded-full bg-zinc-900/90 border border-zinc-800/80 px-3 py-1 text-xs text-zinc-400">
                      <span>{msg.content}</span>
                      <span className="text-[10px] text-zinc-600">
                        {formatTime(msg.timestamp)}
                      </span>
                    </span>
                  </div>
                );
              }

              const isMe =
                (socketId && msg.senderId === socketId) ||
                (!msg.senderId && msg.sender === username);

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2.5 ${isMe ? "flex-row-reverse" : "flex-row"
                    }`}
                >
                  <UserAvatar
                    name={msg.sender}
                    color={msg.avatarColor || "#6366f1"}
                    image={msg.avatarImage}
                    size={32}
                  />

                  <div
                    className={`flex flex-col max-w-[75%] sm:max-w-[65%] ${isMe ? "items-end" : "items-start"
                      }`}
                  >
                    <div
                      className={`flex items-baseline gap-2 mb-1 px-1 ${isMe ? "flex-row-reverse" : "flex-row"
                        }`}
                    >
                      <span className="text-xs font-medium text-zinc-300">
                        {isMe ? "You" : msg.sender}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words ${isMe
                        ? "bg-indigo-600 text-white rounded-br-sm"
                        : "bg-zinc-900 border border-zinc-800/90 text-zinc-100 rounded-bl-sm"
                        }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Typing indicator + Composer */}
        <div className="px-4 pb-4 pt-2 shrink-0">
          <div className="h-5 mb-1 px-1 flex items-center">
            {typingText && (
              <div className="flex items-center gap-2 text-xs text-indigo-400">
                <span className="flex gap-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:300ms]" />
                </span>
                <span>{typingText}</span>
              </div>
            )}
          </div>

          <div className="flex items-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-2 focus-within:border-indigo-500/70 focus-within:ring-2 focus-within:ring-indigo-500/15 transition">
            <textarea
              rows={1}
              maxLength={2000}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={!connected}
              placeholder={
                connected
                  ? `Message #${activeRoom?.name || currentRoomId}… (Enter to send)`
                  : "Reconnecting to server…"
              }
              className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none max-h-32"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!connected || !draft.trim()}
              aria-label="Send message"
              className="h-9 w-9 shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 flex items-center justify-center text-white transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>

      {/* Right Sidebar: Online Users */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 w-60 bg-zinc-900 border-l border-zinc-800/80 flex flex-col transition-transform duration-200 xl:static xl:translate-x-0 ${showUsersDrawer ? "translate-x-0" : "translate-x-full"
          }`}
      >
        <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <Users className="h-4 w-4 text-emerald-400" />
            <span>Online — {onlineUsers.length}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowUsersDrawer(false)}
            className="xl:hidden p-1 text-zinc-400 hover:text-zinc-200"
            aria-label="Close online users"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {onlineUsers.map((u) => {
            const isSelf = u.id === socketId;
            return (
              <div
                key={u.id}
                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-zinc-800/50 transition"
              >
                <div className="relative shrink-0">
                  <UserAvatar
                    name={u.username}
                    color={u.avatarColor}
                    image={u.avatarImage}
                    size={28}
                    textClass="text-[11px]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-zinc-900" />
                </div>
                <span className="text-sm text-zinc-200 truncate">
                  {u.username}
                  {isSelf && (
                    <span className="ml-1.5 text-[11px] text-zinc-500">
                      (you)
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
