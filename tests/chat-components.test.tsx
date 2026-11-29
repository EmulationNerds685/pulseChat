// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import EmptyRoomState from "@/components/chat/EmptyRoomState";
import JumpToLatestPill from "@/components/chat/JumpToLatestPill";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageItem from "@/components/chat/MessageItem";
import TypingIndicator from "@/components/chat/TypingIndicator";
import type { ChatMessage } from "@/types/chat";
import { MAX_MESSAGE_LENGTH } from "@/types/constants";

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

describe("MessageItem", () => {
  const baseMessage: ChatMessage = {
    id: "m-1",
    type: "message",
    sender: "Alice",
    userId: "u-1",
    avatarColor: "#6366f1",
    content: "Hello world",
    roomId: "general",
    timestamp: "2026-11-29T12:00:00.000Z",
  };

  it("renders own message right-aligned in accent bubble with no avatar or sender name", () => {
    const { container } = render(
      <MessageItem message={baseMessage} isMe={true} />
    );
    expect(screen.queryByText("Alice")).toBeNull();
    expect(screen.queryByText("You")).toBeNull();
    expect(screen.getByText("Hello world")).toBeTruthy();
    expect(container.firstElementChild?.className).toContain("flex-row-reverse");
    const bubble = screen.getByText("Hello world").parentElement;
    expect(bubble?.className).toContain("bg-accent");
  });

  it("renders other user first-in-group with sender name and surface-raised bubble", () => {
    const { container } = render(
      <MessageItem
        message={baseMessage}
        isMe={false}
        isFirstInGroup={true}
        isLastInGroup={true}
      />
    );
    expect(screen.getByText("Alice")).toBeTruthy();
    expect(screen.getByText("Hello world")).toBeTruthy();
    expect(container.firstElementChild?.className).toContain("flex-row");
    expect(container.firstElementChild?.className).not.toContain(
      "flex-row-reverse"
    );
    const bubble = screen.getByText("Hello world").parentElement;
    expect(bubble?.className).toContain("bg-surface-raised");
  });

  it("omits sender name and avatar on grouped continuation messages", () => {
    render(
      <MessageItem
        message={baseMessage}
        isMe={false}
        isFirstInGroup={false}
        isLastInGroup={true}
      />
    );
    expect(screen.queryByText("Alice")).toBeNull();
    expect(screen.getByText("Hello world")).toBeTruthy();
  });

  it("renders 1-3 emoji-only messages at text-3xl without bubble background", () => {
    render(
      <MessageItem
        message={{ ...baseMessage, content: "🚀✨" }}
        isMe={false}
      />
    );
    const emojiEl = screen.getByText("🚀✨");
    expect(emojiEl.className).toContain("text-3xl");
    expect(emojiEl.className).not.toContain("bg-surface-raised");
    expect(emojiEl.className).not.toContain("bg-accent");
  });

  it("renders fenced code blocks safely and treats HTML-like strings as plain text", () => {
    const xss = `<img src=x onerror=alert(1)>`;
    const { container } = render(
      <MessageItem
        message={{
          ...baseMessage,
          content: `Beware ${xss}\n\`\`\`ts\nconst a = "${xss}";\n\`\`\``,
        }}
        isMe={false}
      />
    );
    // No <img> element should ever be injected from message content
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("ts")).toBeTruthy();
    expect(screen.getByText(`Beware ${xss}`)).toBeTruthy();
    expect(screen.getByText(`const a = "${xss}";`)).toBeTruthy();
  });

  it("collapses messages over 1200 characters with a Show more / Show less toggle", () => {
    const longText = "A".repeat(1400);
    render(
      <MessageItem
        message={{ ...baseMessage, content: longText }}
        isMe={false}
      />
    );

    const toggle = screen.getByRole("button", { name: "Show more" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(longText)).toBeNull();

    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Show less" })).toBeTruthy();
    expect(screen.getByText(longText)).toBeTruthy();
  });

  it("copies message text and announces Copied state", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<MessageItem message={baseMessage} isMe={false} />);

    const copyButton = screen.getByRole("button", { name: "Copy message" });
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("Hello world");
      expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
      expect(screen.getByText("Message copied")).toBeTruthy();
    });
  });

  it("renders system message variant as centered pill", () => {
    const sysMsg: ChatMessage = {
      ...baseMessage,
      id: "sys-1",
      type: "system",
      sender: "System",
      content: "Alice joined #general",
    };
    render(<MessageItem message={sysMsg} isMe={false} />);
    expect(screen.getByText("Alice joined #general")).toBeTruthy();
    expect(screen.queryByText("Alice")).toBeNull();
  });
});

describe("EmptyRoomState & JumpToLatestPill", () => {
  it("renders mono room name with # for public and without # for private", () => {
    const { rerender } = render(
      <EmptyRoomState roomName="general" isPrivate={false} />
    );
    expect(screen.getByText("#general")).toBeTruthy();

    rerender(<EmptyRoomState roomName="design-critique" isPrivate={true} />);
    expect(screen.getByText("design-critique")).toBeTruthy();
  });

  it("renders JumpToLatestPill only when count > 0 and triggers onClick", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <JumpToLatestPill count={0} onClick={onClick} />
    );
    expect(screen.queryByRole("button")).toBeNull();

    rerender(<JumpToLatestPill count={4} onClick={onClick} />);
    const btn = screen.getByRole("button", {
      name: "Jump to latest (4 new messages)",
    });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("MessageComposer", () => {
  it("sends message and clears draft on Enter", () => {
    const onSendMessage = vi.fn();
    const onDraftChange = vi.fn();
    const onStopTyping = vi.fn();

    render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        onSendMessage={onSendMessage}
        onDraftChange={onDraftChange}
        onStopTyping={onStopTyping}
      />
    );

    const textarea = screen.getByPlaceholderText(
      "Message #general… (Enter to send)"
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "Hi there" } });
    expect(onDraftChange).toHaveBeenCalledWith("Hi there");

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSendMessage).toHaveBeenCalledWith("Hi there");
    expect(onStopTyping).toHaveBeenCalledTimes(1);
    expect(textarea.value).toBe("");
  });

  it("does not send on Shift+Enter (allows newline)", () => {
    const onSendMessage = vi.fn();
    render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        onSendMessage={onSendMessage}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const textarea = screen.getByPlaceholderText(
      "Message #general… (Enter to send)"
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "Line 1" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    expect(onSendMessage).not.toHaveBeenCalled();
    expect(textarea.value).toBe("Line 1");
  });

  it("does not send on Enter while IME composition is active", () => {
    const onSendMessage = vi.fn();
    render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        onSendMessage={onSendMessage}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const textarea = screen.getByPlaceholderText(
      "Message #general… (Enter to send)"
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "にほんご" } });
    fireEvent.compositionStart(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSendMessage).not.toHaveBeenCalled();

    fireEvent.compositionEnd(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSendMessage).toHaveBeenCalledWith("にほんご");
  });

  it("shows character counter at 90% and highlights danger at 100% limit", () => {
    render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const textarea = screen.getByPlaceholderText(
      "Message #general… (Enter to send)"
    ) as HTMLTextAreaElement;

    // Below 90% (1799 chars) -> counter hidden
    fireEvent.change(textarea, { target: { value: "a".repeat(1799) } });
    expect(screen.queryByText(`1799/${MAX_MESSAGE_LENGTH}`)).toBeNull();

    // At 90% (1800 chars) -> counter visible, not danger
    fireEvent.change(textarea, { target: { value: "a".repeat(1800) } });
    const counter90 = screen.getByText(`1800/${MAX_MESSAGE_LENGTH}`);
    expect(counter90).toBeTruthy();
    expect(counter90.className).not.toContain("text-danger-text");

    // At 100% (2000 chars) -> counter turns danger-colored
    fireEvent.change(textarea, {
      target: { value: "a".repeat(MAX_MESSAGE_LENGTH) },
    });
    const counter100 = screen.getByText(
      `${MAX_MESSAGE_LENGTH}/${MAX_MESSAGE_LENGTH}`
    );
    expect(counter100.className).toContain("text-danger-text");
  });

  it("disables textarea and send button and displays reconnecting state while disconnected", () => {
    render(
      <MessageComposer
        connected={false}
        roomLabel="#general"
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const textarea = screen.getByPlaceholderText(
      "Reconnecting…"
    ) as HTMLTextAreaElement;
    const sendButton = screen.getByLabelText(
      "Send message"
    ) as HTMLButtonElement;

    expect(textarea.disabled).toBe(true);
    expect(sendButton.disabled).toBe(true);
    expect(
      screen.getByText(
        "Reconnecting… Messaging is paused until connection resumes."
      )
    ).toBeTruthy();
  });
});

describe("TypingIndicator", () => {
  it("renders empty fixed-height slot when nobody is typing", () => {
    const { container } = render(<TypingIndicator otherTyping={[]} />);
    expect(container.textContent).toBe("");
    expect(container.firstElementChild?.className).toContain("h-5");
  });

  it("formats text for 1, 2, and 3+ typing users with motion-safe dots", () => {
    const { container, rerender } = render(
      <TypingIndicator otherTyping={[{ id: "s1", username: "Alice" }]} />
    );
    expect(screen.getByText("Alice is typing…")).toBeTruthy();
    expect(container.innerHTML).toContain("motion-safe:animate-bounce");

    rerender(
      <TypingIndicator
        otherTyping={[
          { id: "s1", username: "Alice" },
          { id: "s2", username: "Bob" },
        ]}
      />
    );
    expect(screen.getByText("Alice and Bob are typing…")).toBeTruthy();

    rerender(
      <TypingIndicator
        otherTyping={[
          { id: "s1", username: "Alice" },
          { id: "s2", username: "Bob" },
          { id: "s3", username: "Charlie" },
        ]}
      />
    );
    expect(screen.getByText("Alice and 2 others are typing…")).toBeTruthy();
  });
});
