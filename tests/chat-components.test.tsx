// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageItem from "@/components/chat/MessageItem";
import TypingIndicator from "@/components/chat/TypingIndicator";
import type { ChatMessage } from "@/types/chat";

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

  it("renders own message variant with 'You' label and indigo bubble", () => {
    const { container } = render(
      <MessageItem message={baseMessage} isMe={true} />
    );
    expect(screen.getByText("You")).toBeTruthy();
    expect(screen.getByText("Hello world")).toBeTruthy();
    expect(container.firstElementChild?.className).toContain("flex-row-reverse");
    expect(screen.getByText("Hello world").className).toContain("bg-accent");
  });

  it("renders other user message variant with sender name and zinc bubble", () => {
    const { container } = render(
      <MessageItem message={baseMessage} isMe={false} />
    );
    expect(screen.getByText("Alice")).toBeTruthy();
    expect(screen.getByText("Hello world")).toBeTruthy();
    expect(container.firstElementChild?.className).toContain("flex-row");
    expect(container.firstElementChild?.className).not.toContain(
      "flex-row-reverse"
    );
    expect(screen.getByText("Hello world").className).toContain("bg-surface");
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
    expect(screen.queryByText("You")).toBeNull();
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

  it("disables textarea and send button while disconnected", () => {
    const onSendMessage = vi.fn();
    render(
      <MessageComposer
        connected={false}
        roomLabel="#general"
        onSendMessage={onSendMessage}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const textarea = screen.getByPlaceholderText(
      "Reconnecting to server…"
    ) as HTMLTextAreaElement;
    const sendButton = screen.getByLabelText(
      "Send message"
    ) as HTMLButtonElement;

    expect(textarea.disabled).toBe(true);
    expect(sendButton.disabled).toBe(true);
  });
});

describe("TypingIndicator", () => {
  it("renders empty slot when nobody is typing", () => {
    const { container } = render(<TypingIndicator otherTyping={[]} />);
    expect(container.textContent).toBe("");
  });

  it("formats text for 1, 2, and 3+ typing users", () => {
    const { rerender } = render(
      <TypingIndicator otherTyping={[{ id: "s1", username: "Alice" }]} />
    );
    expect(screen.getByText("Alice is typing…")).toBeTruthy();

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
