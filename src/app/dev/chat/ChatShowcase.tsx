"use client";

import { useCallback, useRef, useState } from "react";
import ConnectionBanner from "@/components/chat/ConnectionBanner";
import DeleteMessageDialog from "@/components/chat/DeleteMessageDialog";
import JumpToLatestPill from "@/components/chat/JumpToLatestPill";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageFeed from "@/components/chat/MessageFeed";
import TypingIndicator from "@/components/chat/TypingIndicator";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import type {
  ChatMessage,
  MessageDeliveryStatus,
  MessageReplyPreview,
  RoomMemberSummary,
  RoomReadState,
  TypingUser,
} from "@/types/chat";
import { MAX_MESSAGE_LENGTH, REPLY_SNIPPET_MAX_LENGTH } from "@/types/constants";

const CURRENT_USER_ID = "dev-user-me";

const MOCK_MENTION_MEMBERS: RoomMemberSummary[] = [
  { userId: "u-maya", username: "Maya Lin", avatarColor: "#ec4899", avatarMode: "COLOR" },
  { userId: "u-sarah", username: "Sarah Chen", avatarColor: "#06b6d4", avatarMode: "COLOR" },
  { userId: "u-alex-long", username: "Alexandria_Montgomery_99", avatarColor: "#10b981", avatarMode: "COLOR" },
  { userId: CURRENT_USER_ID, username: "You", avatarColor: "#6366f1", avatarMode: "COLOR" },
];

const MOCK_MENTION_NAMES: Record<string, string> = Object.fromEntries(
  MOCK_MENTION_MEMBERS.map((m) => [m.userId, m.username])
);

function buildMockReaders(count: number, lastReadMessageId: string): RoomReadState[] {
  const baseNames = ["Maya Lin", "Sarah Chen", "Alex Rivera", "Sam Park", "Jordan Lee"];
  const colors = ["#ec4899", "#06b6d4", "#10b981", "#f59e0b", "#8b5cf6"];
  return Array.from({ length: count }, (_, i) => ({
    userId: `reader-${i + 1}`,
    username: i < baseNames.length ? baseNames[i] : `Teammate ${i + 1}`,
    avatarColor: colors[i % colors.length],
    avatarMode: "COLOR",
    lastReadMessageId,
    readAt: new Date(Date.now() - i * 60_000).toISOString(),
  }));
}

function buildLongMessage(): string {
  const paragraph =
    "This is a realistic long-form engineering update used to verify the 1200-character collapse threshold, overflow wrapping, and Show more / Show less toggle behavior across desktop and 375px mobile viewports. ";
  return paragraph.repeat(12).slice(0, MAX_MESSAGE_LENGTH);
}

function buildMockMessages(): ChatMessage[] {
  const now = new Date();
  const todayAt = (hours: number, minutes: number) => {
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours,
      minutes,
      0
    );
    return d.toISOString();
  };
  const yesterdayAt = (hours: number, minutes: number) => {
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      hours,
      minutes,
      0
    );
    return d.toISOString();
  };
  const olderAt = (daysAgo: number, hours: number, minutes: number) => {
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - daysAgo,
      hours,
      minutes,
      0
    );
    return d.toISOString();
  };

  return [
    {
      id: "m-old-1",
      type: "message",
      sender: "Maya Lin",
      userId: "u-maya",
      avatarColor: "#ec4899",
      content: "Kicking off the UI-4 redesign thread for the chat feed.",
      roomId: "design-critique",
      timestamp: olderAt(10, 14, 20),
    },
    {
      id: "m-yest-1",
      type: "message",
      sender: "Alexandria_Montgomery_99",
      userId: "u-alex-long",
      avatarColor: "#10b981",
      content:
        "Testing a 24-character display name along with an inline `groupMessages()` reference and a long unbroken URL: https://example.com/very/long/unbroken/path/segment/with-query-params?token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_abcdefghijklmnopqrstuvwxyz0123456789",
      roomId: "design-critique",
      timestamp: yesterdayAt(16, 40),
    },
    {
      id: "m-yest-2",
      type: "message",
      sender: "Alexandria_Montgomery_99",
      userId: "u-alex-long",
      avatarColor: "#10b981",
      content:
        "Second message in the same group within 5 minutes — avatar and name should be omitted.",
      roomId: "design-critique",
      timestamp: yesterdayAt(16, 42),
    },
    {
      id: "m-sys-1",
      type: "system",
      sender: "System",
      content: "Sarah Chen joined #design-critique",
      roomId: "design-critique",
      timestamp: todayAt(9, 10),
    },
    {
      id: "m-sys-leave",
      type: "system",
      sender: "System",
      content: "Sarah Chen left #design-critique",
      roomId: "design-critique",
      timestamp: todayAt(9, 11),
    },
    {
      id: "m-long-quote",
      type: "message",
      sender: "You",
      userId: CURRENT_USER_ID,
      avatarColor: "#6366f1",
      content: "Replying to a very long single-line quoted snippet to verify ellipsis truncation without glyph clipping.",
      roomId: "design-critique",
      timestamp: todayAt(9, 11),
      replyToId: "m-yest-1",
      replyTo: {
        id: "m-yest-1",
        senderName: "Alexandria_Montgomery_99",
        snippet:
          "Testing a very long quoted snippet with descenders (g, j, p, q, y) that must truncate cleanly to a single line with an ellipsis and expose the full text on hover via title.",
      },
    },
    {
      id: "m-tall-img",
      type: "message",
      sender: "Maya Lin",
      userId: "u-maya",
      avatarColor: "#ec4899",
      content: "",
      roomId: "design-critique",
      timestamp: todayAt(9, 11),
      attachments: [
        {
          id: "att-tall-1",
          url: "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22600%22%20height%3D%22900%22%3E%3Crect%20width%3D%22600%22%20height%3D%22900%22%20fill%3D%22%2327272a%22%2F%3E%3Ctext%20x%3D%22300%22%20y%3D%22460%22%20fill%3D%22%23f4f4f5%22%20font-size%3D%2228%22%20text-anchor%3D%22middle%22%3E600x900%20Tall%20Image%3C%2Ftext%3E%3C%2Fsvg%3E",
          fileName: "tall-poster.png",
          mime: "image/png",
          size: 120_000,
          width: 600,
          height: 900,
        },
      ],
    },
    {
      id: "m-tall-followup",
      type: "message",
      sender: "Maya Lin",
      userId: "u-maya",
      avatarColor: "#ec4899",
      content: "Follow-up in the same tall-image group — avatar stays top-aligned beside my name.",
      roomId: "design-critique",
      timestamp: todayAt(9, 11),
    },
    {
      id: "m-small-img",
      type: "message",
      sender: "Sarah Chen",
      userId: "u-sarah",
      avatarColor: "#06b6d4",
      content: "",
      roomId: "design-critique",
      timestamp: todayAt(9, 11),
      attachments: [
        {
          id: "att-small-1",
          url: "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22120%22%20height%3D%2280%22%3E%3Crect%20width%3D%22120%22%20height%3D%2280%22%20fill%3D%22%234f46e5%22%2F%3E%3Ctext%20x%3D%2260%22%20y%3D%2245%22%20fill%3D%22white%22%20font-size%3D%2212%22%20text-anchor%3D%22middle%22%3E120x80%3C%2Ftext%3E%3C%2Fsvg%3E",
          fileName: "small-badge.png",
          mime: "image/png",
          size: 4096,
          width: 120,
          height: 80,
        },
      ],
    },
    {
      id: "m-today-1",
      type: "message",
      sender: "Sarah Chen",
      userId: "u-sarah",
      avatarColor: "#06b6d4",
      content: "Here is the pure parser snippet we reviewed:\n```ts\nexport function greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n```",
      roomId: "design-critique",
      timestamp: todayAt(9, 12),
    },
    {
      id: "m-today-2",
      type: "message",
      sender: "Sarah Chen",
      userId: "u-sarah",
      avatarColor: "#06b6d4",
      content: "And an unclosed fence stays plain text:\n```ts\nconst notClosed = true;",
      roomId: "design-critique",
      timestamp: todayAt(9, 13),
    },
    {
      id: "m-today-markdown",
      type: "message",
      sender: "Sarah Chen",
      userId: "u-sarah",
      avatarColor: "#06b6d4",
      content:
        "## Markdown check\n**Bold**, *italic*, ~~strike~~, and `inlineCode()`.\n> Blockquote with https://example.com/docs\n- Item one\n- Item two",
      roomId: "design-critique",
      timestamp: todayAt(9, 14),
      attachments: [
        {
          id: "att-dev-1",
          url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          fileName: "preview-1.png",
          width: 800,
          height: 600,
          mime: "image/png",
          size: 12345,
        },
        {
          id: "att-dev-2",
          url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
          fileName: "preview-2.png",
          width: 600,
          height: 800,
          mime: "image/png",
          size: 23456,
        },
      ],
    },
    {
      id: "m-today-3",
      type: "message",
      sender: "You",
      userId: CURRENT_USER_ID,
      avatarColor: "#6366f1",
      content: "Looks super clean! Checking grouped own bubbles right now.",
      roomId: "design-critique",
      timestamp: todayAt(9, 15),
      editedAt: todayAt(9, 16),
      reactions: [
        { emoji: "👍", count: 3, reactedByMe: true },
        { emoji: "🎉", count: 1, reactedByMe: false },
      ],
    },
    {
      id: "m-today-deleted",
      type: "message",
      sender: "Sarah Chen",
      userId: "u-sarah",
      avatarColor: "#06b6d4",
      content: "",
      deletedAt: todayAt(9, 16),
      roomId: "design-critique",
      timestamp: todayAt(9, 15),
    },
    {
      id: "m-today-reply",
      type: "message",
      sender: "Maya Lin",
      userId: "u-maya",
      avatarColor: "#ec4899",
      content: "Replying directly to the code snippet above — looks ready to ship!",
      replyToId: "m-today-1",
      replyTo: {
        id: "m-today-1",
        senderName: "Sarah Chen",
        snippet: "Here is the pure parser snippet we reviewed:",
      },
      reactions: [{ emoji: "❤️", count: 2, reactedByMe: false }],
      roomId: "design-critique",
      timestamp: todayAt(9, 16),
    },
    {
      id: "m-today-reply-deleted",
      type: "message",
      sender: "You",
      userId: CURRENT_USER_ID,
      avatarColor: "#6366f1",
      content: "This quote points to a message that was deleted.",
      replyToId: "m-today-deleted",
      replyTo: {
        id: "m-today-deleted",
        senderName: "Sarah Chen",
        snippet: "",
        deleted: true,
      },
      roomId: "design-critique",
      timestamp: todayAt(9, 16),
    },
    {
      id: "m-today-4",
      type: "message",
      sender: "You",
      userId: CURRENT_USER_ID,
      avatarColor: "#6366f1",
      content: "No avatar or name on own messages, and 4px grouped corners.",
      roomId: "design-critique",
      timestamp: todayAt(9, 16),
    },
    {
      id: "m-today-5",
      type: "message",
      sender: "You",
      userId: CURRENT_USER_ID,
      avatarColor: "#6366f1",
      content: "🚀✨🔥",
      roomId: "design-critique",
      timestamp: todayAt(9, 17),
    },
    {
      id: "m-today-6",
      type: "message",
      sender: "Maya Lin",
      userId: "u-maya",
      avatarColor: "#ec4899",
      content: "🎉",
      roomId: "design-critique",
      timestamp: todayAt(9, 18),
    },
    {
      id: "m-today-7",
      type: "message",
      sender: "Maya Lin",
      userId: "u-maya",
      avatarColor: "#ec4899",
      content: buildLongMessage(),
      roomId: "design-critique",
      timestamp: todayAt(9, 25),
    },
  ];
}

const MOCK_TYPING: TypingUser[] = [
  { id: "sock-1", username: "Sarah Chen" },
  { id: "sock-2", username: "Maya Lin" },
];

type FeedMode = "populated" | "empty-public" | "empty-private";

export default function ChatShowcase() {
  const [messages, setMessages] = useState<ChatMessage[]>(buildMockMessages);
  const [connected, setConnected] = useState(true);
  const [narrow, setNarrow] = useState(false);
  const [feedMode, setFeedMode] = useState<FeedMode>("populated");
  const [showTyping, setShowTyping] = useState(true);
  const [jumpCount, setJumpCount] = useState(3);
  const [deliveryStatus, setDeliveryStatus] =
    useState<MessageDeliveryStatus>("sent");
  const [readerCount, setReaderCount] = useState<number>(2);
  const [receiptsOn, setReceiptsOn] = useState(true);
  const [showUnreadDivider, setShowUnreadDivider] = useState(true);
  const [isRoomOwner, setIsRoomOwner] = useState(true);
  const [populatedPrivate, setPopulatedPrivate] = useState(false);
  const [soloRoom, setSoloRoom] = useState(false);
  const [showDraftPreview, setShowDraftPreview] = useState(false);
  const [replyingTo, setReplyingTo] = useState<MessageReplyPreview | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<ChatMessage | null>(
    null
  );
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    string | null
  >(null);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const handleSendMessage = useCallback(
    (content: string, mentionedUserIds?: string[], replyToId?: string) => {
      setMessages((prev) => {
        const target = replyToId
          ? prev.find((m) => m.id === replyToId)
          : undefined;
        const next: ChatMessage = {
          id: `dev-msg-${Date.now()}`,
          type: "message",
          sender: "You",
          userId: CURRENT_USER_ID,
          avatarColor: "#6366f1",
          mentionedUserIds,
          deliveryStatus,
          content,
          roomId: "design-critique",
          timestamp: new Date().toISOString(),
          replyToId: replyToId ?? null,
          replyTo: target
            ? {
                id: target.id,
                senderName: target.sender,
                snippet: target.content
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, REPLY_SNIPPET_MAX_LENGTH),
              }
            : null,
          reactions: [],
        };
        return [...prev, next];
      });
      setFeedMode("populated");
    },
    [deliveryStatus]
  );

  const handleEditMessage = useCallback(
    async (
      messageId: string,
      content: string,
      mentionedUserIds?: string[]
    ): Promise<string | null> => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                content,
                editedAt: new Date().toISOString(),
                mentionedUserIds: mentionedUserIds ?? m.mentionedUserIds,
              }
            : m
        )
      );
      return null;
    },
    []
  );

  const handleConfirmDelete = useCallback(
    async (messageId: string): Promise<string | null> => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === messageId) {
            return {
              ...m,
              content: "",
              deletedAt: new Date().toISOString(),
              mentionedUserIds: [],
              reactions: [],
            };
          }
          if (m.replyTo?.id === messageId) {
            return {
              ...m,
              replyTo: { ...m.replyTo, snippet: "", deleted: true },
            };
          }
          return m;
        })
      );
      return null;
    },
    []
  );

  const handleToggleReaction = useCallback(
    (messageId: string, emoji: string) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const existing = m.reactions ?? [];
          const found = existing.find((r) => r.emoji === emoji);
          const nextReactions = !found
            ? [...existing, { emoji, count: 1, reactedByMe: true }]
            : found.reactedByMe
              ? found.count <= 1
                ? existing.filter((r) => r.emoji !== emoji)
                : existing.map((r) =>
                    r.emoji === emoji
                      ? { ...r, count: r.count - 1, reactedByMe: false }
                      : r
                  )
              : existing.map((r) =>
                  r.emoji === emoji
                    ? { ...r, count: r.count + 1, reactedByMe: true }
                    : r
                );
          return { ...m, reactions: nextReactions };
        })
      );
    },
    []
  );

  const handleJumpToMessage = useCallback((messageId: string) => {
    const el = feedRef.current?.querySelector<HTMLElement>(
      `[data-message-id="${messageId}"]`
    );
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(messageId);
    setTimeout(() => setHighlightedMessageId(null), 1500);
  }, []);

  const decoratedMessages = messages.map((m, idx) => {
    if (m.id === "m-today-4") {
      return {
        ...m,
        deliveryStatus,
        mentionedUserIds: ["u-maya"],
        content:
          "Hey @Maya Lin — testing mention chips, delivery status, and Seen by below!",
      };
    }
    if (m.id === "m-today-6") {
      return {
        ...m,
        mentionedUserIds: [CURRENT_USER_ID],
      };
    }
    if (idx === messages.length - 1 && m.userId === CURRENT_USER_ID) {
      return { ...m, deliveryStatus };
    }
    return m;
  });

  const visibleMessages = feedMode === "populated" ? decoratedMessages : [];
  const latestOwnMsg = [...visibleMessages]
    .reverse()
    .find((m) => m.userId === CURRENT_USER_ID && m.type === "message");
  const mockReadStates =
    latestOwnMsg && receiptsOn
      ? buildMockReaders(readerCount, latestOwnMsg.id)
      : [];
  const isPrivate =
    feedMode === "empty-private" ||
    (feedMode === "populated" && populatedPrivate);
  const roomName = isPrivate ? "design-critique" : "general";

  return (
    <div className="min-h-dvh bg-canvas text-text flex flex-col">
      <header className="border-b border-border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-semibold text-text">
            PulseChat — <span className="font-mono text-accent-text">/dev/chat</span>{" "}
            Fixture
          </h1>
          <p className="text-xs text-text-muted">
            Visual inspection harness for MessageFeed, MessageItem, EmptyRoomState,
            TypingIndicator, and MessageComposer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={connected ? "primary" : "secondary"}
            onClick={() => setConnected((v) => !v)}
          >
            {connected ? "Connected" : "Disconnected"}
          </Button>
          <Button
            size="sm"
            variant={narrow ? "primary" : "secondary"}
            onClick={() => setNarrow((v) => !v)}
          >
            {narrow ? "375px Mobile" : "Desktop Width"}
          </Button>
          <Button
            size="sm"
            variant={feedMode === "populated" ? "primary" : "secondary"}
            onClick={() => setFeedMode("populated")}
          >
            Populated
          </Button>
          <Button
            size="sm"
            variant={feedMode === "empty-public" ? "primary" : "secondary"}
            onClick={() => setFeedMode("empty-public")}
          >
            Empty (#general)
          </Button>
          <Button
            size="sm"
            variant={feedMode === "empty-private" ? "primary" : "secondary"}
            onClick={() => setFeedMode("empty-private")}
          >
            Empty (Private)
          </Button>
          <Button
            size="sm"
            variant={showTyping ? "primary" : "secondary"}
            onClick={() => setShowTyping((v) => !v)}
          >
            Typing: {showTyping ? "On" : "Off"}
          </Button>
          <Button
            size="sm"
            variant={jumpCount > 0 ? "primary" : "secondary"}
            onClick={() => setJumpCount((c) => (c > 0 ? 0 : 3))}
          >
            Jump Pill: {jumpCount > 0 ? jumpCount : "Off"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setDeliveryStatus((s) =>
                s === "sent" ? "sending" : s === "sending" ? "failed" : "sent"
              )
            }
          >
            Status: {deliveryStatus}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setReaderCount((c) =>
                c === 0 ? 1 : c === 1 ? 2 : c === 2 ? 5 : c === 5 ? 20 : 0
              )
            }
          >
            Readers: {readerCount}
          </Button>
          <Button
            size="sm"
            variant={receiptsOn ? "primary" : "secondary"}
            onClick={() => setReceiptsOn((v) => !v)}
          >
            Receipts: {receiptsOn ? "On" : "Off"}
          </Button>
          <Button
            size="sm"
            variant={showUnreadDivider ? "primary" : "secondary"}
            onClick={() => setShowUnreadDivider((v) => !v)}
          >
            Unread Divider: {showUnreadDivider ? "On" : "Off"}
          </Button>
          <Button
            size="sm"
            variant={isRoomOwner ? "primary" : "secondary"}
            onClick={() => setIsRoomOwner((v) => !v)}
          >
            Owner Mod: {isRoomOwner ? "On" : "Off"}
          </Button>
          <Button
            size="sm"
            variant={populatedPrivate ? "primary" : "secondary"}
            onClick={() => setPopulatedPrivate((v) => !v)}
          >
            Room: {populatedPrivate ? "Private" : "Public"}
          </Button>
          <Button
            size="sm"
            variant={soloRoom ? "primary" : "secondary"}
            onClick={() => setSoloRoom((v) => !v)}
          >
            Mentions: {soloRoom ? "Solo" : "All"}
          </Button>
          <Button
            size="sm"
            variant={showDraftPreview ? "primary" : "secondary"}
            onClick={() => setShowDraftPreview((v) => !v)}
          >
            Upload Preview: {showDraftPreview ? "On" : "Off"}
          </Button>
        </div>
      </header>

      <div className="flex-1 flex justify-center p-4 overflow-hidden">
        <div
          className={cn(
            "flex flex-col h-[calc(100dvh-7.5rem)] rounded-card border border-border bg-canvas overflow-hidden transition-all duration-base",
            narrow ? "w-[375px]" : "w-full max-w-6xl"
          )}
        >
          <ConnectionBanner connected={connected} />
          <MessageFeed
            feedRef={feedRef}
            messagesEndRef={messagesEndRef}
            messages={visibleMessages}
            currentUserId={CURRENT_USER_ID}
            socketId="dev-socket"
            roomName={roomName}
            isPrivate={isPrivate}
            hasMoreHistory={feedMode === "populated"}
            loadingMoreHistory={false}
            dimmed={!connected && visibleMessages.length > 0}
            unreadDividerMessageId={showUnreadDivider ? "m-today-6" : null}
            readStates={mockReadStates}
            showReadReceipts={receiptsOn}
            isRoomOwner={isRoomOwner}
            highlightedMessageId={highlightedMessageId}
            mentionNamesById={MOCK_MENTION_NAMES}
            onRetryMessage={() => setDeliveryStatus("sent")}
            onReplyMessage={(msg) =>
              setReplyingTo({
                id: msg.id,
                senderName: msg.sender,
                snippet: msg.content
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, REPLY_SNIPPET_MAX_LENGTH),
              })
            }
            onEditMessage={handleEditMessage}
            onRequestDeleteMessage={(msg) => setDeletingMessage(msg)}
            onToggleReaction={handleToggleReaction}
            onJumpToMessage={handleJumpToMessage}
            onScroll={() => {}}
            onLoadMore={() => {}}
          />

          <div className="px-4 pb-4 pt-2 shrink-0">
            <div className="mx-auto w-full max-w-[820px] relative">
              <JumpToLatestPill
                count={jumpCount}
                onClick={() => {
                  setJumpCount(0);
                  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
              />
              <TypingIndicator otherTyping={showTyping ? MOCK_TYPING : []} />
              <MessageComposer
                connected={connected}
                roomLabel={isPrivate ? roomName : `#${roomName}`}
                currentUserId={CURRENT_USER_ID}
                mentionCandidates={
                  soloRoom
                    ? MOCK_MENTION_MEMBERS.filter(
                        (m) => m.userId === CURRENT_USER_ID
                      )
                    : MOCK_MENTION_MEMBERS
                }
                replyingTo={replyingTo}
                uploadsEnabled={true}
                draftAttachments={
                  showDraftPreview
                    ? [
                        {
                          localId: "dev-draft-1",
                          fileName: "preview-screenshot.png",
                          previewUrl:
                            "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2280%22%20height%3D%2280%22%3E%3Crect%20width%3D%2280%22%20height%3D%2280%22%20fill%3D%22%234f46e5%22%2F%3E%3C%2Fsvg%3E",
                          progress: 100,
                          status: "ready",
                        },
                      ]
                    : []
                }
                onRemoveDraft={() => setShowDraftPreview(false)}
                onCancelReply={() => setReplyingTo(null)}
                onSendMessage={handleSendMessage}
                onDraftChange={() => {}}
                onStopTyping={() => {}}
              />
            </div>
          </div>
        </div>
      </div>

      <DeleteMessageDialog
        open={Boolean(deletingMessage)}
        message={deletingMessage}
        isOwnMessage={deletingMessage?.userId === CURRENT_USER_ID}
        onClose={() => setDeletingMessage(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
