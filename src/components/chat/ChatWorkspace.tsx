"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { useDrawers } from "@/hooks/useDrawers";
import { useImageUploads } from "@/hooks/useImageUploads";
import { useMessageScroll } from "@/hooks/useMessageScroll";
import { useReadReceipts } from "@/hooks/useReadReceipts";
import { useTypingEmitter } from "@/hooks/useTypingEmitter";
import { isOwnMessage } from "@/lib/chatUiHelpers";
import type {
  AvatarMode,
  ChatMessage,
  DmSummary,
  DmUserSummary,
  MessageReplyPreview,
  OnlineUser,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
  RoomUnreadCount,
  TypingUser,
} from "@/types/chat";
import { REPLY_SNIPPET_MAX_LENGTH } from "@/types/constants";
import ChannelSidebar from "./ChannelSidebar";
import ConnectionBanner from "./ConnectionBanner";
import CreateRoomModal from "./CreateRoomModal";
import DeleteMessageDialog from "./DeleteMessageDialog";
import DeleteRoomDialog from "./DeleteRoomDialog";
import EditRoomModal from "./EditRoomModal";
import JumpToLatestPill from "./JumpToLatestPill";
import MessageComposer from "./MessageComposer";
import MessageFeed from "./MessageFeed";
import NewDmModal from "./NewDmModal";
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
  uploadsEnabled?: boolean;
  currentRoomId: string;
  rooms: RoomSummary[];
  dms?: DmSummary[];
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
  onSearchUsers?: (
    query: string
  ) => Promise<{ ok: boolean; users?: DmUserSummary[]; error?: string }>;
  onStartDm?: (userId: string) => Promise<string | null>;
  onHideDm?: (roomId: string) => Promise<string | null>;
  onUpdateProfile?: (
    name: string,
    avatarColor: string,
    avatarMode: AvatarMode,
    readReceipts?: boolean
  ) => Promise<string | null>;
  onSendMessage: (
    content: string,
    mentionedUserIds?: string[],
    replyToId?: string,
    attachmentIds?: string[]
  ) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onEditMessage?: (
    messageId: string,
    content: string,
    mentionedUserIds?: string[]
  ) => Promise<string | null>;
  onDeleteMessage?: (messageId: string) => Promise<string | null>;
  onToggleReaction?: (messageId: string, emoji: string) => void;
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
  uploadsEnabled = false,
  currentRoomId,
  rooms,
  dms = [],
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
  onSearchUsers,
  onStartDm,
  onHideDm,
  onUpdateProfile,
  onSendMessage,
  onRetryMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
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
  const [startingDm, setStartingDm] = useState(false);
  const [editingRoom, setEditingRoom] = useState(false);
  const [confirmingDeleteRoom, setConfirmingDeleteRoom] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [replyingTo, setReplyingTo] = useState<MessageReplyPreview | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<ChatMessage | null>(
    null
  );
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    string | null
  >(null);
  const [selfDeleteAnnouncement, setSelfDeleteAnnouncement] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepthRef = useRef(0);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    drafts: draftAttachments,
    hasUploading,
    announcement: uploadAnnouncement,
    addFiles,
    retryConfirm,
    removeDraft,
    clearDrafts,
  } = useImageUploads({
    roomId: currentRoomId,
    enabled: uploadsEnabled,
    connected,
  });

  const activeRoom = rooms.find((r) => r.id === currentRoomId);
  const activeDm = dms.find((d) => d.id === currentRoomId) ?? null;
  const isDirectRoom = Boolean(activeDm);
  const isRoomOwner = Boolean(
    !isDirectRoom && activeRoom?.ownerId && activeRoom.ownerId === currentUserId
  );
  const otherTyping = typingUsers.filter((u) => u.id !== socketId);

  useEffect(() => {
    setEditingRoom(false);
    setConfirmingDeleteRoom(false);
    setReplyingTo(null);
    setDeletingMessage(null);
    setHighlightedMessageId(null);
  }, [currentRoomId]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (announceTimerRef.current) clearTimeout(announceTimerRef.current);
    };
  }, []);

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

  useEffect(() => {
    if (isDirectRoom) {
      closeUsersDrawer();
    }
  }, [isDirectRoom, closeUsersDrawer]);

  const {
    feedRef,
    feedContentRef,
    composerContainerRef,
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

  const noopMarkRead = useCallback(() => { }, []);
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

  const handleReplyMessage = useCallback((msg: ChatMessage) => {
    setReplyingTo({
      id: msg.id,
      senderName: msg.sender,
      snippet: msg.content
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, REPLY_SNIPPET_MAX_LENGTH),
    });
  }, []);

  const handleJumpToMessage = useCallback(
    (messageId: string) => {
      const container = feedRef.current;
      if (!container) return;
      const escaped =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(messageId)
          : messageId.replace(/"/g, '\\"');
      const target = container.querySelector<HTMLElement>(
        `[data-message-id="${escaped}"]`
      );
      if (!target) return;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView?.({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "center",
      });
      setHighlightedMessageId(messageId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedMessageId(null);
      }, 1500);
    },
    [feedRef]
  );

  const handleConfirmDeleteMessage = useCallback(
    async (messageId: string): Promise<string | null> => {
      if (!onDeleteMessage) return "Deleting messages is not available.";
      const err = await onDeleteMessage(messageId);
      if (!err) {
        setSelfDeleteAnnouncement("Message deleted");
        if (announceTimerRef.current) clearTimeout(announceTimerRef.current);
        announceTimerRef.current = setTimeout(() => {
          setSelfDeleteAnnouncement("");
        }, 1500);
      }
      return err;
    },
    [onDeleteMessage]
  );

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

  const roomName = activeDm
    ? activeDm.peer.name
    : activeRoom?.name || currentRoomId;
  const isPrivate = isDirectRoom || Boolean(activeRoom?.isPrivate);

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
        dms={dms}
        currentRoomId={currentRoomId}
        unreadByRoom={unreadByRoom}
        onSelectRoom={handleSelectRoom}
        onOpenCreateRoom={() => {
          closeRoomsDrawer();
          setCreatingRoom(true);
        }}
        onOpenNewDm={
          onSearchUsers && onStartDm
            ? () => {
                closeRoomsDrawer();
                setStartingDm(true);
              }
            : undefined
        }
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
        onDragEnter={(e) => {
          if (!uploadsEnabled || !connected) return;
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsDraggingFile(true);
        }}
        onDragOver={(e) => {
          if (!uploadsEnabled || !connected) return;
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
        }}
        onDragLeave={(e) => {
          if (!uploadsEnabled) return;
          e.preventDefault();
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) setIsDraggingFile(false);
        }}
        onDrop={(e) => {
          if (!uploadsEnabled || !connected) return;
          e.preventDefault();
          dragDepthRef.current = 0;
          setIsDraggingFile(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            addFiles(e.dataTransfer.files);
          }
        }}
        className="relative flex-1 flex flex-col min-w-0 bg-canvas focus:outline-none"
      >
        {isDraggingFile && uploadsEnabled && connected && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-accent bg-canvas/90 text-accent-text shadow-lg"
          >
            <ImagePlus className="h-8 w-8" />
            <p className="text-sm font-medium text-text">
              Drop images to upload
            </p>
            <p className="text-xs text-text-muted">
              PNG, JPEG, WebP, or GIF · max 5 MB each
            </p>
          </div>
        )}
        <RoomHeader
          activeRoom={activeRoom}
          activeDm={activeDm}
          currentRoomId={currentRoomId}
          isRoomOwner={isRoomOwner}
          canEditRoom={Boolean(onEditRoom)}
          canDeleteRoom={Boolean(onDeleteRoom)}
          onlineCount={onlineUsers.length}
          connected={connected}
          loadingUsers={loadingUsers}
          onOpenRoomsDrawer={openRoomsDrawer}
          onOpenEditRoom={() => setEditingRoom(true)}
          onOpenDeleteRoom={() => setConfirmingDeleteRoom(true)}
          onHideDm={
            activeDm && onHideDm
              ? () => {
                  void onHideDm(activeDm.id);
                }
              : undefined
          }
          onToggleUsersDrawer={toggleUsersDrawer}
        />

        <ConnectionBanner connected={connected} />

        <NoticeBanner notice={notice} onDismiss={onDismissNotice} />

        <MessageFeed
          feedRef={feedRef}
          feedContentRef={feedContentRef}
          messagesEndRef={messagesEndRef}
          messages={messages}
          currentUserId={currentUserId}
          currentUsername={username}
          socketId={socketId}
          roomName={roomName}
          isPrivate={isPrivate}
          isDirect={isDirectRoom}
          hasMoreHistory={hasMoreHistory}
          loadingMoreHistory={loadingMoreHistory}
          loadingHistory={loadingHistory}
          dimmed={!connected && messages.length > 0}
          unreadDividerMessageId={unreadDividerMessageId}
          readStates={readStates}
          showReadReceipts={readReceipts}
          isRoomOwner={isRoomOwner}
          highlightedMessageId={highlightedMessageId}
          mentionNamesById={mentionNamesById}
          onRetryMessage={onRetryMessage}
          onReplyMessage={handleReplyMessage}
          onEditMessage={onEditMessage}
          onRequestDeleteMessage={
            onDeleteMessage ? (msg) => setDeletingMessage(msg) : undefined
          }
          onToggleReaction={onToggleReaction}
          onJumpToMessage={handleJumpToMessage}
          onScroll={handleCombinedScroll}
          onLoadMore={handleManualLoadMore}
        />

        <div
          ref={composerContainerRef}
          className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0 relative"
        >
          <div className="mx-auto w-full max-w-[820px] relative">
            <JumpToLatestPill
              count={unreadBelowCount}
              onClick={handleCombinedJump}
            />

            <TypingIndicator otherTyping={otherTyping} />

            <MessageComposer
              connected={connected}
              roomLabel={isDirectRoom ? roomName : isPrivate ? roomName : `#${roomName}`}
              isDirect={isDirectRoom}
              currentUserId={currentUserId}
              mentionCandidates={isDirectRoom ? [] : combinedMentionCandidates}
              replyingTo={replyingTo}
              uploadsEnabled={uploadsEnabled}
              draftAttachments={draftAttachments}
              hasUploading={hasUploading}
              uploadAnnouncement={uploadAnnouncement}
              onAddFiles={addFiles}
              onRetryConfirm={retryConfirm}
              onRemoveDraft={removeDraft}
              onClearDrafts={clearDrafts}
              onCancelReply={() => setReplyingTo(null)}
              onSearchMembers={onSearchMembers}
              onSendMessage={onSendMessage}
              onDraftChange={notifyDraftChange}
              onStopTyping={stopTyping}
            />
          </div>
        </div>
      </main>

      {!isDirectRoom && (
        <OnlineUsersSidebar
          open={showUsersDrawer}
          onClose={closeUsersDrawer}
          onlineUsers={onlineUsers}
          socketId={socketId}
          loadingUsers={loadingUsers}
        />
      )}

      {/* Modals */}
      <CreateRoomModal
        open={creatingRoom}
        onClose={() => setCreatingRoom(false)}
        onCreateRoom={onCreateRoom}
      />

      {onSearchUsers && onStartDm && (
        <NewDmModal
          open={startingDm}
          onClose={() => setStartingDm(false)}
          onSearchUsers={onSearchUsers}
          onStartDm={onStartDm}
        />
      )}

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

      {onDeleteMessage && (
        <DeleteMessageDialog
          open={Boolean(deletingMessage)}
          message={deletingMessage}
          isOwnMessage={Boolean(
            deletingMessage &&
            isOwnMessage(deletingMessage, currentUserId, socketId)
          )}
          onClose={() => setDeletingMessage(null)}
          onConfirmDelete={handleConfirmDeleteMessage}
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

      <span className="sr-only" aria-live="polite">
        {selfDeleteAnnouncement}
      </span>
    </div>
  );
}
