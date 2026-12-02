// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageItem from "@/components/chat/MessageItem";
import RoomListItem from "@/components/chat/RoomListItem";
import SeenByIndicator from "@/components/chat/SeenByIndicator";
import { useReadReceipts } from "@/hooks/useReadReceipts";
import { formatSeenByText } from "@/lib/seenBy";
import type {
  ChatMessage,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
} from "@/types/chat";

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function makeReaders(count: number): RoomReadState[] {
  const names = ["Maya", "Alex", "Sam", "Jordan", "Chris"];
  return Array.from({ length: count }, (_, i) => ({
    userId: `u-${i}`,
    username: names[i] ?? `User${i + 1}`,
    avatarColor: "#6366f1",
    avatarMode: "COLOR",
    lastReadMessageId: "m-1",
    readAt: "2026-11-30T10:00:00.000Z",
  }));
}

describe("formatSeenByText & SeenByIndicator", () => {
  it("formats seen-line text for 0, 1, 2, 3, and 12 readers", () => {
    expect(formatSeenByText(makeReaders(0))).toBe("Sent");
    expect(formatSeenByText(makeReaders(1))).toBe("Seen by Maya");
    expect(formatSeenByText(makeReaders(2))).toBe("Seen by Maya and Alex");
    expect(formatSeenByText(makeReaders(3))).toBe(
      "Seen by Maya, Alex, and Sam"
    );
    expect(formatSeenByText(makeReaders(12))).toBe("Seen by 12");
  });

  it("opens reader popover on click/focus, closes on Escape, and has no axe violations", async () => {
    const { container } = render(
      <SeenByIndicator readers={makeReaders(2)} />
    );

    const trigger = screen.getByRole("button", {
      name: "Seen by Maya and Alex",
    });
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Seen by details" })).toBeTruthy();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Seen by details" })
    ).toBeNull();
  });

  it("renders only 'Seen' without username or popover in DMs", () => {
    render(
      <SeenByIndicator
        isDirect
        readers={[
          {
            userId: "u-maya",
            username: "Maya",
            avatarColor: "#ec4899",
            avatarImage: null,
            avatarMode: "COLOR",
            lastReadMessageId: "m-1",
            readAt: "2026-11-30T10:05:00.000Z",
          },
        ]}
      />
    );

    expect(screen.getByText("Seen")).toBeTruthy();
    expect(screen.queryByText(/Seen by/i)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("useReadReceipts", () => {
  const msgs: ChatMessage[] = [
    {
      id: "m-1",
      type: "message",
      sender: "Maya",
      userId: "u-maya",
      content: "Hi",
      roomId: "general",
      timestamp: "2026-11-30T10:00:00.000Z",
    },
  ];

  function Harness({
    connected = true,
    hasJumpToLatest = false,
    nearBottom = true,
    onMarkRead,
  }: {
    connected?: boolean;
    hasJumpToLatest?: boolean;
    nearBottom?: boolean;
    onMarkRead: (roomId: string, messageId: string) => void;
  }) {
    const feedRef = createRef<HTMLDivElement>();
    useReadReceipts({
      roomId: "general",
      messages: msgs,
      connected,
      feedRef,
      hasJumpToLatest,
      onMarkRead,
    });

    return (
      <div
        ref={(el) => {
          (feedRef as { current: HTMLDivElement | null }).current = el;
          if (el) {
            Object.defineProperty(el, "scrollHeight", {
              value: 1000,
              configurable: true,
            });
            Object.defineProperty(el, "clientHeight", {
              value: 400,
              configurable: true,
            });
            Object.defineProperty(el, "scrollTop", {
              value: nearBottom ? 600 : 100,
              configurable: true,
            });
          }
        }}
      />
    );
  }

  it("does not mark read when hidden, unfocused, scrolled up, or jump pill is visible", () => {
    const onMarkRead = vi.fn();

    // Hidden tab
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { rerender } = render(<Harness onMarkRead={onMarkRead} />);
    expect(onMarkRead).not.toHaveBeenCalled();

    // Visible & focused, but scrolled up (>120px from bottom)
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    rerender(<Harness nearBottom={false} onMarkRead={onMarkRead} />);
    expect(onMarkRead).not.toHaveBeenCalled();

    // Near bottom, but Jump to latest pill is showing
    rerender(
      <Harness nearBottom={true} hasJumpToLatest={true} onMarkRead={onMarkRead} />
    );
    expect(onMarkRead).not.toHaveBeenCalled();

    // Visible, focused, near bottom, no jump pill -> marks read
    rerender(
      <Harness
        nearBottom={true}
        hasJumpToLatest={false}
        onMarkRead={onMarkRead}
      />
    );
    expect(onMarkRead).toHaveBeenCalledWith("general", "m-1");
  });
});

describe("Delivery status, Retry, Mention chips & Combobox", () => {
  const baseMsg: ChatMessage = {
    id: "m-opt",
    clientId: "cid-1",
    type: "message",
    sender: "Alex",
    userId: "u-me",
    avatarColor: "#6366f1",
    content: "Hello @Maya",
    roomId: "general",
    timestamp: "2026-11-30T10:00:00.000Z",
  };

  it("renders Sending, Failed + Retry button, and announces failure", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <MessageItem
        message={{ ...baseMsg, deliveryStatus: "sending" }}
        isMe={true}
      />
    );
    expect(screen.getByText("Sending…")).toBeTruthy();

    rerender(
      <MessageItem
        message={{ ...baseMsg, deliveryStatus: "failed" }}
        isMe={true}
        onRetryMessage={onRetry}
      />
    );
    expect(screen.getByText("Failed")).toBeTruthy();
    expect(
      screen.getByText("Message failed to send. Retry available")
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: "cid-1" })
    );
  });

  it("highlights mentions ONLY when backed by message.mentionedUserIds", () => {
    const { rerender } = render(
      <MessageItem
        message={{ ...baseMsg, mentionedUserIds: [] }}
        isMe={false}
        currentUserId="u-maya"
        mentionNamesById={{ "u-maya": "Maya" }}
      />
    );
    // Plain text without mentionedUserIds -> no highlight chip
    expect(screen.queryByText("@Maya")).toBeNull();

    rerender(
      <MessageItem
        message={{ ...baseMsg, mentionedUserIds: ["u-maya"] }}
        isMe={false}
        currentUserId="u-maya"
        mentionNamesById={{ "u-maya": "Maya" }}
      />
    );
    const chip = screen.getByText("@Maya");
    expect(chip.className).toContain("bg-accent");
  });

  it("opens accessible mention combobox on @, selects with keyboard, sends mentionedUserIds, and passes axe", async () => {
    const onSend = vi.fn();
    const candidates: RoomMemberSummary[] = [
      { userId: "u-maya", username: "Maya", avatarColor: "#ec4899" },
      { userId: "u-sam", username: "Sam", avatarColor: "#10b981" },
    ];

    const { container } = render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        mentionCandidates={candidates}
        onSendMessage={onSend}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const combobox = screen.getByRole("combobox");
    const textarea = screen.getByLabelText(
      "Message #general"
    ) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Hi @M", selectionStart: 5 } });

    expect(screen.getByRole("listbox", { name: "Mention a member" })).toBeTruthy();
    expect(combobox.getAttribute("aria-expanded")).toBe("true");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    // Select via Enter -> inserts "@Maya " without sending
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
    expect(textarea.value).toBe("Hi @Maya ");

    // Send on next Enter -> passes mentionedUserIds: ["u-maya"]
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Hi @Maya", ["u-maya"]);
  });

  it("renders RoomListItem unread (99+ cap) and mention badges with sr-only summary and passes axe", async () => {
    const room: RoomSummary = {
      id: "general",
      name: "general",
      description: "Lobby",
      isPrivate: false,
      ownerId: null,
      userCount: 5,
    };

    const { container } = render(
      <RoomListItem
        room={room}
        isActive={false}
        unreadCount={120}
        mentionCount={2}
        tabIndex={0}
        onSelectRoom={vi.fn()}
      />
    );

    expect(screen.getByText("99+")).toBeTruthy();
    expect(screen.getByText("@")).toBeTruthy();
    expect(screen.getByText(/120 unread, 2 mentions/)).toBeTruthy();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
