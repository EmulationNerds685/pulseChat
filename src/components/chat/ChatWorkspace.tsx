"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useDrawers } from "@/hooks/useDrawers";
import { useMessageScroll } from "@/hooks/useMessageScroll";
import { useReadReceipts } from "@/hooks/useReadReceipts";
import { useTypingEmitter } from "@/hooks/useTypingEmitter";
import type {
  AvatarMode,
  ChatMessage,
  OnlineUser,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
  RoomUnreadCount,
  TypingUser,
} from "@/types/chat";
import ChannelSidebar from "./ChannelSidebar";
import ConnectionBanner from "./ConnectionBanner";
import CreateRoomModal from "./CreateRoomModal";
import DeleteRoomDialog from "./DeleteRoomDialog";
import EditRoomModal from "./EditRoomModal";
import JumpToLatestPill from "./JumpToLatestPill";
import MessageComposer from "./MessageComposer";
import MessageFeed from "./MessageFeed";
import NoticeBanner from "./NoticeBanner";
import OnlineUsersSidebar from "./OnlineUsersSidebar";
import ProfileModal from "./ProfileModal";
import RoomHeader from "./RoomHeader";
import TypingIndicator from "./TypingIndicator";

export interface ChatWorkspaceProps {
  currentUserId: string;
  username: string;
  avatarColor: string;
  avatarImage?: string | null;
  avatarMode?: AvatarMode;
  readReceipts?: boolean;
  socketId: string | undefined;
  connected: boolean;
  currentRoomId: string;
  rooms: RoomSummary[];
  unreadByRoom?: Record<string, RoomUnreadCount>;
  unreadDividerMessageId?: string | null;
  readStates?: RoomReadState[];
  mentionCandidates?: RoomMemberSummary[];
  messages: ChatMessage[];
  hasMoreHistory?: boolean;
  loadingMoreHistory?: boolean;
  loadingHistory?: boolean;
  loadingUsers?: boolean;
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
  onUpdateProfile?: (
    name: string,
    avatarColor: string,
    avatarMode: AvatarMode,
    readReceipts?: boolean
  ) => Promise<string | null>;
  onSendMessage: (content: string, mentionedUserIds?: string[]) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onSearchMembers?: (query: string) => void;
  onMarkRead?: (roomId: string, messageId: string) => void;
  onMarkAllRead?: () => void;
  onClearUnreadDivider?: () => void;
  onLoadMoreHistory?: () => void;
  onTypingStart: () => void;
  onTypingStop: () => void;
  onLeave: () => void;
}

export default function ChatWorkspace({
  currentUserId,
  username,
  avatarColor,
  avatarImage,
  avatarMode = "PHOTO",
  readReceipts = true,
  socketId,
  connected,
  currentRoomId,
  rooms,
  unreadByRoom,
  unreadDividerMessageId = null,
  readStates = [],
  mentionCandidates = [],
  messages,
  hasMoreHistory = false,
  loadingMoreHistory = false,
  loadingHistory = false,
  loadingUsers = false,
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
  onRetryMessage,
  onSearchMembers,
  onMarkRead,
  onMarkAllRead,
  onClearUnreadDivider,
  onLoadMoreHistory,
  onTypingStart,
  onTypingStop,
  onLeave,
}: ChatWorkspaceProps) {
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [editingRoom, setEditingRoom] = useState(false);
  const [confirmingDeleteRoom, setConfirmingDeleteRoom] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);

  const activeRoom = rooms.find((r) => r.id === currentRoomId);
  const isRoomOwner = Boolean(
    activeRoom?.ownerId && activeRoom.ownerId === currentUserId
  );
  const otherTyping = typingUsers.filter((u) => u.id !== socketId);

  useEffect(() => {
    setEditingRoom(false);
    setConfirmingDeleteRoom(false);
  }, [currentRoomId]);

  const {
    showRoomsDrawer,
    showUsersDrawer,
    openRoomsDrawer,
    closeRoomsDrawer,
    toggleUsersDrawer,
    closeUsersDrawer,
  } = useDrawers({
    currentRoomId,
  });

  const {
    feedRef,
    messagesEndRef,
    unreadBelowCount,
    handleFeedScroll,
    handleJumpToLatest,
    capturePrependSnapshot,
  } = useMessageScroll({
    currentRoomId,
    messages,
    currentUserId,
    socketId,
    otherTypingCount: otherTyping.length,
    hasMoreHistory,
    loadingMoreHistory,
    onLoadMoreHistory,
  });

  const noopMarkRead = useCallback(() => {}, []);
  const { checkAndMarkRead } = useReadReceipts({
    roomId: currentRoomId,
    messages,
    connected,
    feedRef,
    hasJumpToLatest: unreadBelowCount > 0,
    onMarkRead: onMarkRead ?? noopMarkRead,
    onReachedBottom: onClearUnreadDivider,
  });

  const handleCombinedScroll = useCallback(() => {
    handleFeedScroll();
    checkAndMarkRead();
  }, [handleFeedScroll, checkAndMarkRead]);

  const handleCombinedJump = useCallback(() => {
    handleJumpToLatest();
    onClearUnreadDivider?.();
  }, [handleJumpToLatest, onClearUnreadDivider]);

  const { notifyDraftChange, stopTyping } = useTypingEmitter({
    currentRoomId,
    onTypingStart,
    onTypingStop,
  });

  const handleSelectRoom = useCallback(
    (roomId: string) => {
      onSwitchRoom(roomId);
      closeRoomsDrawer();
    },
    [onSwitchRoom, closeRoomsDrawer]
  );

  const handleManualLoadMore = useCallback(() => {
    capturePrependSnapshot();
    onLoadMoreHistory?.();
  }, [capturePrependSnapshot, onLoadMoreHistory]);

  const combinedMentionCandidates = useMemo(() => {
    const byId = new Map<string, RoomMemberSummary>();
    for (const u of onlineUsers) {
      byId.set(u.userId, {
        userId: u.userId,
        username: u.username,
        avatarColor: u.avatarColor,
        avatarImage: u.avatarImage ?? null,
        avatarMode: u.avatarMode ?? "PHOTO",
      });
    }
    for (const m of mentionCandidates) {
      if (!byId.has(m.userId)) {
        byId.set(m.userId, m);
      }
    }
    return Array.from(byId.values());
  }, [onlineUsers, mentionCandidates]);

  const mentionNamesById = useMemo(() => {
    const map: Record<string, string> = {
      [currentUserId]: username,
    };
    for (const u of onlineUsers) {
      map[u.userId] = u.username;
    }
    for (const m of mentionCandidates) {
      map[m.userId] = m.username;
    }
    for (const r of readStates) {
      map[r.userId] = r.username;
    }
    for (const msg of messages) {
      if (msg.userId && msg.sender) {
        map[msg.userId] = msg.sender;
      }
    }
    return map;
  }, [currentUserId, username, onlineUsers, mentionCandidates, readStates, messages]);

  const roomName = activeRoom?.name || currentRoomId;
  const isPrivate = Boolean(activeRoom?.isPrivate);

  return (
    <div className="h-dvh flex bg-canvas text-text overflow-hidden">
      <a
        href="#chat-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-on-accent focus:shadow-lg"
      >
        Skip to chat
      </a>

      <ChannelSidebar
        open={showRoomsDrawer}
        onClose={closeRoomsDrawer}
        rooms={rooms}
        currentRoomId={currentRoomId}
        unreadByRoom={unreadByRoom}
        onSelectRoom={handleSelectRoom}
        onOpenCreateRoom={() => {
          closeRoomsDrawer();
          setCreatingRoom(true);
        }}
        onMarkAllRead={onMarkAllRead}
        username={username}
        avatarColor={avatarColor}
        avatarImage={avatarImage}
        avatarMode={avatarMode}
        connected={connected}
        canEditProfile={Boolean(onUpdateProfile)}
        onOpenProfile={() => {
          closeRoomsDrawer();
          setEditingProfile(true);
        }}
        onLeave={onLeave}
      />

      <main
        id="chat-main"
        tabIndex={-1}
        aria-label="Chat feed"
        className="flex-1 flex flex-col min-w-0 bg-canvas focus:outline-none"
      >
        <RoomHeader
          activeRoom={activeRoom}
          currentRoomId={currentRoomId}
          isRoomOwner={isRoomOwner}
          canEditRoom={Boolean(onEditRoom)}
          canDeleteRoom={Boolean(onDeleteRoom)}
          onlineCount={onlineUsers.length}
          onOpenRoomsDrawer={openRoomsDrawer}
          onOpenEditRoom={() => setEditingRoom(true)}
          onOpenDeleteRoom={() => setConfirmingDeleteRoom(true)}
          onToggleUsersDrawer={toggleUsersDrawer}
        />

        <ConnectionBanner connected={connected} />

        <NoticeBanner notice={notice} onDismiss={onDismissNotice} />

        <MessageFeed
          feedRef={feedRef}
          messagesEndRef={messagesEndRef}
          messages={messages}
          currentUserId={currentUserId}
          currentUsername={username}
          socketId={socketId}
          roomName={roomName}
          isPrivate={isPrivate}
          hasMoreHistory={hasMoreHistory}
          loadingMoreHistory={loadingMoreHistory}
          loadingHistory={loadingHistory}
          unreadDividerMessageId={unreadDividerMessageId}
          readStates={readStates}
          showReadReceipts={readReceipts}
          mentionNamesById={mentionNamesById}
          onRetryMessage={onRetryMessage}
          onScroll={handleCombinedScroll}
          onLoadMore={handleManualLoadMore}
        />

        <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0 relative">
          <JumpToLatestPill
            count={unreadBelowCount}
            onClick={handleCombinedJump}
          />

          <TypingIndicator otherTyping={otherTyping} />

          <MessageComposer
            connected={connected}
            roomLabel={isPrivate ? roomName : `#${roomName}`}
            mentionCandidates={combinedMentionCandidates}
            onSearchMembers={onSearchMembers}
            onSendMessage={onSendMessage}
            onDraftChange={notifyDraftChange}
            onStopTyping={stopTyping}
          />
        </div>
      </main>

      <OnlineUsersSidebar
        open={showUsersDrawer}
        onClose={closeUsersDrawer}
        onlineUsers={onlineUsers}
        socketId={socketId}
        loadingUsers={loadingUsers}
      />

      {/* Modals */}
      <CreateRoomModal
        open={creatingRoom}
        onClose={() => setCreatingRoom(false)}
        onCreateRoom={onCreateRoom}
      />

      {onEditRoom && (
        <EditRoomModal
          open={editingRoom}
          room={activeRoom ?? null}
          onClose={() => setEditingRoom(false)}
          onEditRoom={onEditRoom}
        />
      )}

      {onDeleteRoom && (
        <DeleteRoomDialog
          open={confirmingDeleteRoom}
          room={activeRoom ?? null}
          onClose={() => setConfirmingDeleteRoom(false)}
          onDeleteRoom={onDeleteRoom}
        />
      )}

      {onUpdateProfile && (
        <ProfileModal
          open={editingProfile}
          onClose={() => setEditingProfile(false)}
          initialName={username}
          initialColor={avatarColor}
          initialAvatarMode={avatarMode}
          initialReadReceipts={readReceipts}
          avatarImage={avatarImage}
          onUpdateProfile={onUpdateProfile}
        />
      )}
    </div>
  );
}
