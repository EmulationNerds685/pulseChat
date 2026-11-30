"use client";

import { useCallback, useRef, useState } from "react";
import JumpToLatestPill from "@/components/chat/JumpToLatestPill";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageFeed from "@/components/chat/MessageFeed";
import TypingIndicator from "@/components/chat/TypingIndicator";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import type {
  ChatMessage,
  MessageDeliveryStatus,
  RoomMemberSummary,
  RoomReadState,
  TypingUser,
} from "@/types/chat";
import { MAX_MESSAGE_LENGTH } from "@/types/constants";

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
      id: "m-today-3",
      type: "message",
      sender: "You",
      userId: CURRENT_USER_ID,
      avatarColor: "#6366f1",
      content: "Looks super clean! Checking grouped own bubbles right now.",
      roomId: "design-critique",
      timestamp: todayAt(9, 15),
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

  const feedRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const handleSendMessage = useCallback(
    (content: string, mentionedUserIds?: string[]) => {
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
      };
      setMessages((prev) => [...prev, next]);
      setFeedMode("populated");
    },
    [deliveryStatus]
  );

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
  const isPrivate = feedMode === "empty-private";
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
        </div>
      </header>

      <div className="flex-1 flex justify-center p-4 overflow-hidden">
        <div
          className={cn(
            "flex flex-col h-[calc(100dvh-7.5rem)] rounded-card border border-border bg-canvas overflow-hidden transition-all duration-base",
            narrow ? "w-[375px]" : "w-full max-w-4xl"
          )}
        >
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
            unreadDividerMessageId={showUnreadDivider ? "m-today-6" : null}
            readStates={mockReadStates}
            showReadReceipts={receiptsOn}
            mentionNamesById={MOCK_MENTION_NAMES}
            onRetryMessage={() => setDeliveryStatus("sent")}
            onScroll={() => {}}
            onLoadMore={() => {}}
          />

          <div className="px-4 pb-4 pt-2 shrink-0">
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
              mentionCandidates={MOCK_MENTION_MEMBERS}
              onSendMessage={handleSendMessage}
              onDraftChange={() => {}}
              onStopTyping={() => {}}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
