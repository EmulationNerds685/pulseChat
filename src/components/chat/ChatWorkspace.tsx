"use client";

import { useCallback, useEffect, useState } from "react";
import { useDrawers } from "@/hooks/useDrawers";
import { useMessageScroll } from "@/hooks/useMessageScroll";
import { useTypingEmitter } from "@/hooks/useTypingEmitter";
import type {
  AvatarMode,
  ChatMessage,
  OnlineUser,
  RoomSummary,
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
  socketId: string | undefined;
  connected: boolean;
  currentRoomId: string;
  rooms: RoomSummary[];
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
    avatarMode: AvatarMode
  ) => Promise<string | null>;
  onSendMessage: (content: string) => void;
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
  socketId,
  connected,
  currentRoomId,
  rooms,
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
        onSelectRoom={handleSelectRoom}
        onOpenCreateRoom={() => {
          closeRoomsDrawer();
          setCreatingRoom(true);
        }}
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
          onScroll={handleFeedScroll}
          onLoadMore={handleManualLoadMore}
        />

        <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0 relative">
          <JumpToLatestPill
            count={unreadBelowCount}
            onClick={handleJumpToLatest}
          />

          <TypingIndicator otherTyping={otherTyping} />

          <MessageComposer
            connected={connected}
            roomLabel={isPrivate ? roomName : `#${roomName}`}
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
          avatarImage={avatarImage}
          onUpdateProfile={onUpdateProfile}
        />
      )}
    </div>
  );
}
