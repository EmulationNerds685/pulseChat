"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useDrawers } from "@/hooks/useDrawers";
import { useMessageScroll } from "@/hooks/useMessageScroll";
import { useTypingEmitter } from "@/hooks/useTypingEmitter";
import type {
  ChatMessage,
  OnlineUser,
  RoomSummary,
  TypingUser,
} from "@/types/chat";
import ChannelSidebar from "./ChannelSidebar";
import DeleteRoomDialog from "./DeleteRoomDialog";
import EditRoomForm from "./EditRoomForm";
import MessageComposer from "./MessageComposer";
import MessageFeed from "./MessageFeed";
import MobileOverlay from "./MobileOverlay";
import NoticeBanner from "./NoticeBanner";
import OnlineUsersSidebar from "./OnlineUsersSidebar";
import RoomHeader from "./RoomHeader";
import TypingIndicator from "./TypingIndicator";

export interface ChatWorkspaceProps {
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

  const handleEscapeTopLayer = useCallback(() => {
    if (confirmingDeleteRoom) {
      setConfirmingDeleteRoom(false);
      return true;
    }
    if (editingRoom) {
      setEditingRoom(false);
      return true;
    }
    if (creatingRoom) {
      setCreatingRoom(false);
      return true;
    }
    if (editingProfile) {
      setEditingProfile(false);
      return true;
    }
    return false;
  }, [confirmingDeleteRoom, editingRoom, creatingRoom, editingProfile]);

  const {
    showRoomsDrawer,
    showUsersDrawer,
    openRoomsDrawer,
    closeRoomsDrawer,
    toggleUsersDrawer,
    closeUsersDrawer,
    closeAllDrawers,
  } = useDrawers({
    currentRoomId,
    onEscapeTopLayer: handleEscapeTopLayer,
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
      <MobileOverlay
        showRoomsDrawer={showRoomsDrawer}
        showUsersDrawer={showUsersDrawer}
        onClose={closeAllDrawers}
      />

      <ChannelSidebar
        open={showRoomsDrawer}
        onClose={closeRoomsDrawer}
        rooms={rooms}
        currentRoomId={currentRoomId}
        onSelectRoom={handleSelectRoom}
        creatingRoom={creatingRoom}
        onToggleCreateRoom={() => setCreatingRoom((v) => !v)}
        onCloseCreateRoom={() => setCreatingRoom(false)}
        onCreateRoom={onCreateRoom}
        username={username}
        avatarColor={avatarColor}
        avatarImage={avatarImage}
        connected={connected}
        editingProfile={editingProfile}
        onToggleProfile={() => setEditingProfile((v) => !v)}
        onCloseProfile={() => setEditingProfile(false)}
        onUpdateProfile={onUpdateProfile}
        onLeave={onLeave}
      />

      <main className="flex-1 flex flex-col min-w-0 bg-canvas">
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

        {confirmingDeleteRoom && activeRoom && onDeleteRoom && (
          <DeleteRoomDialog
            room={activeRoom}
            onDeleteRoom={onDeleteRoom}
            onClose={() => setConfirmingDeleteRoom(false)}
          />
        )}

        {editingRoom && activeRoom && onEditRoom && (
          <EditRoomForm
            room={activeRoom}
            onEditRoom={onEditRoom}
            onCancel={() => setEditingRoom(false)}
          />
        )}

        <NoticeBanner notice={notice} onDismiss={onDismissNotice} />

        <MessageFeed
          feedRef={feedRef}
          messagesEndRef={messagesEndRef}
          messages={messages}
          currentUserId={currentUserId}
          socketId={socketId}
          roomName={roomName}
          isPrivate={isPrivate}
          hasMoreHistory={hasMoreHistory}
          loadingMoreHistory={loadingMoreHistory}
          onScroll={handleFeedScroll}
          onLoadMore={handleManualLoadMore}
        />

        <div className="px-4 pb-4 pt-2 shrink-0 relative">
          {unreadBelowCount > 0 && (
            <div className="flex justify-center mb-2">
              <button
                type="button"
                onClick={handleJumpToLatest}
                className="inline-flex items-center gap-1.5 rounded-full border border-accent-hover/40 bg-accent/90 hover:bg-accent-hover px-3 py-1 text-xs font-medium text-on-accent shadow-lg transition duration-fast cursor-pointer"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Jump to latest ({unreadBelowCount} new)</span>
              </button>
            </div>
          )}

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
      />
    </div>
  );
}
