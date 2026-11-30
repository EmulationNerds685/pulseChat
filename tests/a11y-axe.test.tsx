// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { AppErrorView } from "@/app/error";
import NotFound from "@/app/not-found";
import AuthErrorView from "@/components/AuthErrorView";
import JoinScreen from "@/components/JoinScreen";
import ChatWorkspace from "@/components/chat/ChatWorkspace";
import CreateRoomModal from "@/components/chat/CreateRoomModal";
import DeleteRoomDialog from "@/components/chat/DeleteRoomDialog";
import EditRoomModal from "@/components/chat/EditRoomModal";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageFeed from "@/components/chat/MessageFeed";
import ProfileModal from "@/components/chat/ProfileModal";
import RoomList from "@/components/chat/RoomList";
import { Drawer } from "@/components/ui";
import type { ChatMessage, OnlineUser, RoomSummary } from "@/types/chat";

vi.mock("next-auth/react", () => ({
  signIn: vi.fn(() => new Promise(() => {})),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...rest
  }: {
    src: string;
    alt: string;
    [key: string]: unknown;
  }) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} {...rest} />;
  },
}));

// jsdom does not implement scrollIntoView
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_ROOMS: RoomSummary[] = [
  {
    id: "general",
    name: "general",
    description: "Main lobby",
    isPrivate: false,
    ownerId: null,
    userCount: 3,
  },
  {
    id: "design",
    name: "design",
    description: "UI reviews",
    isPrivate: true,
    ownerId: "u-me",
    userCount: 2,
  },
];

const SAMPLE_USERS: OnlineUser[] = [
  {
    id: "s-me",
    userId: "u-me",
    username: "Alex Rivera",
    avatarColor: "#6366f1",
    avatarImage: null,
    avatarMode: "COLOR",
  },
  {
    id: "s-maya",
    userId: "u-maya",
    username: "Maya Lin",
    avatarColor: "#ec4899",
    avatarImage: null,
    avatarMode: "COLOR",
  },
];

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: "m-1",
    type: "message",
    sender: "Maya Lin",
    userId: "u-maya",
    avatarColor: "#ec4899",
    content: "Hello with `inline` code and:\n```ts\nconst x = 1;\n```",
    roomId: "general",
    timestamp: "2026-11-29T10:00:00.000Z",
  },
  {
    id: "m-2",
    type: "message",
    sender: "Alex Rivera",
    userId: "u-me",
    avatarColor: "#6366f1",
    content: "🚀✨",
    roomId: "general",
    timestamp: "2026-11-29T10:01:00.000Z",
  },
  {
    id: "s-1",
    type: "system",
    sender: "System",
    content: "Sam joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:02:00.000Z",
  },
  {
    id: "s-2",
    type: "system",
    sender: "System",
    content: "Chris joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:03:00.000Z",
  },
  {
    id: "s-3",
    type: "system",
    sender: "System",
    content: "Sam left the chat",
    roomId: "general",
    timestamp: "2026-11-29T10:04:00.000Z",
  },
];

async function expectNoAxeViolations(container: HTMLElement) {
  // jsdom has no Canvas 2D context for axe's color-contrast rule;
  // full WCAG 2.2 AA contrast is verified programmatically in tests/a11y-contrast.test.ts.
  const results = await axe(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(results.violations).toEqual([]);
}

describe("Automated axe WCAG 2.2 AA checks", () => {
  it("Sign-in screen has no axe violations", async () => {
    const { container } = render(<JoinScreen />);
    await expectNoAxeViolations(container);
  });

  it("Auth error screen has no axe violations", async () => {
    const { container } = render(
      <AuthErrorView errorCode="OAuthAccountNotLinked" />
    );
    await expectNoAxeViolations(container);
  });

  it("Not Found (404) screen has no axe violations", async () => {
    const { container } = render(<NotFound />);
    await expectNoAxeViolations(container);
  });

  it("Error boundary view has no axe violations", async () => {
    const { container } = render(<AppErrorView onRetry={vi.fn()} />);
    await expectNoAxeViolations(container);
  });

  it("Workspace shell has no axe violations and includes Skip to chat link and single h1", async () => {
    const { container } = render(
      <ChatWorkspace
        currentUserId="u-me"
        username="Alex Rivera"
        avatarColor="#6366f1"
        avatarMode="COLOR"
        socketId="s-me"
        connected={true}
        currentRoomId="design"
        rooms={SAMPLE_ROOMS}
        messages={SAMPLE_MESSAGES}
        onlineUsers={SAMPLE_USERS}
        typingUsers={[{ id: "s-maya", username: "Maya Lin" }]}
        onSwitchRoom={vi.fn()}
        onCreateRoom={async () => null}
        onEditRoom={async () => null}
        onDeleteRoom={async () => null}
        onUpdateProfile={async () => null}
        onSendMessage={vi.fn()}
        onTypingStart={vi.fn()}
        onTypingStop={vi.fn()}
        onLeave={vi.fn()}
      />
    );

    expect(screen.getByRole("link", { name: "Skip to chat" })).toBeTruthy();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    await expectNoAxeViolations(container);
  });

  it("Modals (Create, Edit, Delete, Profile) have no axe violations", async () => {
    render(
      <CreateRoomModal
        open={true}
        onClose={vi.fn()}
        onCreateRoom={async () => null}
      />
    );
    await expectNoAxeViolations(document.body);
    cleanup();

    render(
      <EditRoomModal
        open={true}
        room={SAMPLE_ROOMS[1]}
        onClose={vi.fn()}
        onEditRoom={async () => null}
      />
    );
    await expectNoAxeViolations(document.body);
    cleanup();

    render(
      <DeleteRoomDialog
        open={true}
        room={SAMPLE_ROOMS[1]}
        onClose={vi.fn()}
        onDeleteRoom={async () => null}
      />
    );
    await expectNoAxeViolations(document.body);
    cleanup();

    render(
      <ProfileModal
        open={true}
        onClose={vi.fn()}
        initialName="Alex Rivera"
        initialColor="#6366f1"
        initialAvatarMode="COLOR"
        avatarImage="https://avatars.githubusercontent.com/u/1?v=4"
        onUpdateProfile={async () => null}
      />
    );
    await expectNoAxeViolations(document.body);
  });

  it("Drawer has no axe violations", async () => {
    render(
      <Drawer open={true} onClose={vi.fn()} side="left" label="Channels">
        <p>Drawer content</p>
      </Drawer>
    );
    await expectNoAxeViolations(document.body);
  });

  it("MessageFeed with all message variants has no axe violations", async () => {
    const { container } = render(
      <MessageFeed
        feedRef={createRef<HTMLDivElement>()}
        messagesEndRef={createRef<HTMLDivElement>()}
        messages={SAMPLE_MESSAGES}
        currentUserId="u-me"
        currentUsername="Alex Rivera"
        socketId="s-me"
        roomName="general"
        isPrivate={false}
        hasMoreHistory={true}
        loadingMoreHistory={false}
        onScroll={vi.fn()}
        onLoadMore={vi.fn()}
      />
    );
    await expectNoAxeViolations(container);
  });

  it("MessageComposer in connected and disconnected states has no axe violations", async () => {
    const { container, rerender } = render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );
    await expectNoAxeViolations(container);

    rerender(
      <MessageComposer
        connected={false}
        roomLabel="#general"
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );
    await expectNoAxeViolations(container);
  });
});

describe("Keyboard & live-region accessibility behaviors", () => {
  it("supports roving tabindex and ArrowDown/ArrowUp navigation in RoomList", () => {
    render(
      <RoomList
        rooms={SAMPLE_ROOMS}
        currentRoomId="general"
        onSelectRoom={vi.fn()}
      />
    );

    const generalBtn = screen.getByRole("button", { name: /general/ });
    const designBtn = screen.getByRole("button", { name: /design/ });

    expect(generalBtn.getAttribute("tabindex")).toBe("0");
    expect(designBtn.getAttribute("tabindex")).toBe("-1");

    generalBtn.focus();
    fireEvent.keyDown(generalBtn, { key: "ArrowDown" });
    expect(document.activeElement).toBe(designBtn);
    expect(designBtn.getAttribute("tabindex")).toBe("0");

    fireEvent.keyDown(designBtn, { key: "ArrowUp" });
    expect(document.activeElement).toBe(generalBtn);
  });

  it("announces only newly arriving messages from others in the live log", () => {
    const feedRef = createRef<HTMLDivElement>();
    const endRef = createRef<HTMLDivElement>();

    const { rerender } = render(
      <MessageFeed
        feedRef={feedRef}
        messagesEndRef={endRef}
        messages={SAMPLE_MESSAGES.slice(0, 2)}
        currentUserId="u-me"
        currentUsername="Alex Rivera"
        socketId="s-me"
        roomName="general"
        isPrivate={false}
        hasMoreHistory={false}
        loadingMoreHistory={false}
        onScroll={vi.fn()}
        onLoadMore={vi.fn()}
      />
    );

    const liveLog = screen.getByRole("log", { name: "New messages" });
    // Initial load must NOT announce
    expect(liveLog.textContent).toBe("");

    // Own new message must NOT announce
    const withOwn: ChatMessage[] = [
      ...SAMPLE_MESSAGES.slice(0, 2),
      {
        id: "m-own-new",
        type: "message",
        sender: "Alex Rivera",
        userId: "u-me",
        content: "My own message",
        roomId: "general",
        timestamp: "2026-11-29T10:05:00.000Z",
      },
    ];
    rerender(
      <MessageFeed
        feedRef={feedRef}
        messagesEndRef={endRef}
        messages={withOwn}
        currentUserId="u-me"
        currentUsername="Alex Rivera"
        socketId="s-me"
        roomName="general"
        isPrivate={false}
        hasMoreHistory={false}
        loadingMoreHistory={false}
        onScroll={vi.fn()}
        onLoadMore={vi.fn()}
      />
    );
    expect(liveLog.textContent).toBe("");

    // Incoming message from another user MUST announce with sender + content
    const withOther: ChatMessage[] = [
      ...withOwn,
      {
        id: "m-other-new",
        type: "message",
        sender: "Maya Lin",
        userId: "u-maya",
        content: "New message from Maya",
        roomId: "general",
        timestamp: "2026-11-29T10:06:00.000Z",
      },
    ];
    rerender(
      <MessageFeed
        feedRef={feedRef}
        messagesEndRef={endRef}
        messages={withOther}
        currentUserId="u-me"
        currentUsername="Alex Rivera"
        socketId="s-me"
        roomName="general"
        isPrivate={false}
        hasMoreHistory={false}
        loadingMoreHistory={false}
        onScroll={vi.fn()}
        onLoadMore={vi.fn()}
      />
    );
    expect(liveLog.textContent).toContain("Maya Lin: New message from Maya");
  });
});
