// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import DeleteMessageDialog from "@/components/chat/DeleteMessageDialog";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageItem from "@/components/chat/MessageItem";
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
  vi.restoreAllMocks();
});

const baseMsg: ChatMessage = {
  id: "m-1",
  type: "message",
  sender: "Alice",
  userId: "u-alice",
  avatarColor: "#6366f1",
  content: "Hello world",
  roomId: "general",
  timestamp: "2026-11-30T10:00:00.000Z",
};

describe("MessageItem: inline edit, delete & owner moderation", () => {
  it("supports inline edit with Enter to save and Escape to cancel, and renders (edited)", async () => {
    const onEditMessage = vi.fn().mockResolvedValue(null);
    const { rerender } = render(
      <MessageItem
        message={baseMsg}
        isMe={true}
        onEditMessage={onEditMessage}
      />
    );

    // Open inline editor
    fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
    const editor = screen.getByRole("textbox", { name: "Edit message" });
    expect((editor as HTMLTextAreaElement).value).toBe("Hello world");

    // Escape cancels without saving
    fireEvent.keyDown(editor, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Edit message" })).toBeNull();
    expect(onEditMessage).not.toHaveBeenCalled();

    // Open again, modify, press Enter to save
    fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
    const editor2 = screen.getByRole("textbox", { name: "Edit message" });
    fireEvent.change(editor2, { target: { value: "Hello edited world" } });
    fireEvent.keyDown(editor2, { key: "Enter" });

    await waitFor(() => {
      expect(onEditMessage).toHaveBeenCalledWith("m-1", "Hello edited world", []);
    });

    // Render with editedAt -> shows (edited) with title tooltip
    rerender(
      <MessageItem
        message={{
          ...baseMsg,
          content: "Hello edited world",
          editedAt: "2026-11-30T10:02:00.000Z",
        }}
        isMe={true}
        onEditMessage={onEditMessage}
      />
    );
    const editedBadge = screen.getByText("(edited)");
    expect(editedBadge.getAttribute("title")).toContain("Edited");
  });

  it("shows Delete on others' messages only when isRoomOwner is true", () => {
    const onRequestDelete = vi.fn();
    const { rerender } = render(
      <MessageItem
        message={baseMsg}
        isMe={false}
        isRoomOwner={false}
        onRequestDeleteMessage={onRequestDelete}
      />
    );
    expect(screen.queryByRole("button", { name: "Delete message" })).toBeNull();

    rerender(
      <MessageItem
        message={baseMsg}
        isMe={false}
        isRoomOwner={true}
        onRequestDeleteMessage={onRequestDelete}
      />
    );
    const delBtn = screen.getByRole("button", { name: "Delete message" });
    fireEvent.click(delBtn);
    expect(onRequestDelete).toHaveBeenCalledWith(baseMsg);
  });

  it("renders muted tombstone with no actions or reactions when deletedAt is set", async () => {
    const { container } = render(
      <MessageItem
        message={{
          ...baseMsg,
          content: "",
          deletedAt: "2026-11-30T10:05:00.000Z",
          reactions: [{ emoji: "👍", count: 2, reactedByMe: true }],
        }}
        isMe={true}
        onEditMessage={vi.fn()}
        onRequestDeleteMessage={vi.fn()}
        onToggleReaction={vi.fn()}
      />
    );

    expect(screen.getByText("This message was deleted")).toBeTruthy();
    expect(screen.queryByRole("toolbar", { name: "Message actions" })).toBeNull();
    expect(screen.queryByRole("button", { name: /reaction/i })).toBeNull();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe("DeleteMessageDialog", () => {
  it("confirms deletion, displays errors on failure, and has no axe violations", async () => {
    const onConfirmDelete = vi.fn().mockResolvedValue("Permission denied");
    const onClose = vi.fn();

    const { container } = render(
      <DeleteMessageDialog
        open={true}
        message={baseMsg}
        isOwnMessage={true}
        onConfirmDelete={onConfirmDelete}
        onClose={onClose}
      />
    );

    expect(screen.getByText("Delete this message?")).toBeTruthy();
    expect(screen.getByText("Hello world")).toBeTruthy();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Delete message" }));
    await waitFor(() => {
      expect(onConfirmDelete).toHaveBeenCalledWith("m-1");
      expect(screen.getByRole("alert").textContent).toBe("Permission denied");
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("MessageItem: reactions & quote-replies", () => {
  it("renders reaction chips with aria-pressed and accessible labels, opens/closes picker with Escape", async () => {
    const onToggleReaction = vi.fn();
    const msg: ChatMessage = {
      ...baseMsg,
      reactions: [
        { emoji: "👍", count: 3, reactedByMe: true },
        { emoji: "🎉", count: 1, reactedByMe: false },
      ],
    };

    const { container } = render(
      <MessageItem
        message={msg}
        isMe={false}
        onToggleReaction={onToggleReaction}
      />
    );

    const thumbsChip = screen.getByRole("button", {
      name: "👍 3 reactions, including you",
    });
    expect(thumbsChip.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(thumbsChip);
    expect(onToggleReaction).toHaveBeenCalledWith("m-1", "👍");

    const partyChip = screen.getByRole("button", { name: "🎉 1 reaction" });
    expect(partyChip.getAttribute("aria-pressed")).toBe("false");

    // Open picker via "+" button
    const addButtons = screen.getAllByRole("button", { name: "Add reaction" });
    fireEvent.click(addButtons[addButtons.length - 1]);
    const dialog = screen.getByRole("dialog", { name: "Choose a reaction" });
    expect(dialog).toBeTruthy();

    // Escape closes picker
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Choose a reaction" })
    ).toBeNull();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("renders clickable quote-reply block and deleted-original fallback", async () => {
    const onJump = vi.fn();
    const { rerender, container } = render(
      <MessageItem
        message={{
          ...baseMsg,
          replyToId: "m-0",
          replyTo: {
            id: "m-0",
            senderName: "Maya",
            snippet: "Original message snippet",
          },
        }}
        isMe={false}
        onJumpToMessage={onJump}
      />
    );

    const quoteBtn = screen.getByRole("button", {
      name: "Jump to message from Maya",
    });
    fireEvent.click(quoteBtn);
    expect(onJump).toHaveBeenCalledWith("m-0");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    rerender(
      <MessageItem
        message={{
          ...baseMsg,
          replyToId: "m-0",
          replyTo: {
            id: "m-0",
            senderName: "Maya",
            snippet: "",
            deleted: true,
          },
        }}
        isMe={false}
        onJumpToMessage={onJump}
      />
    );
    expect(screen.getByText("Original message was deleted")).toBeTruthy();
  });
});

describe("MessageComposer: reply bar", () => {
  it("shows replying bar, cancels on Escape, sends replyToId, and passes axe", async () => {
    const onSend = vi.fn();
    const onCancelReply = vi.fn();

    const { container } = render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        replyingTo={{
          id: "m-1",
          senderName: "Maya",
          snippet: "Let us ship this!",
        }}
        onCancelReply={onCancelReply}
        onSendMessage={onSend}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    expect(screen.getByText("Replying to Maya")).toBeTruthy();
    expect(screen.getByText("Let us ship this!")).toBeTruthy();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    const input = screen.getByRole("textbox", { name: "Message #general" });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onCancelReply).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: "Sounds good!" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Sounds good!", undefined, "m-1");
  });
});

describe("Optimistic reaction toggle rollback", () => {
  it("optimistically updates chip state and rolls back when server ack fails", async () => {
    let resolveAck!: (res: { ok: boolean; error?: string }) => void;
    const emitToggle = vi.fn(
      () =>
        new Promise<{ ok: boolean; error?: string }>((resolve) => {
          resolveAck = resolve;
        })
    );

    function OptimisticHarness() {
      const [msg, setMsg] = useState<ChatMessage>({
        ...baseMsg,
        reactions: [{ emoji: "👍", count: 1, reactedByMe: false }],
      });

      const handleToggle = (_id: string, emoji: string) => {
        const prev = msg.reactions ?? [];
        setMsg((m) => ({
          ...m,
          reactions: (m.reactions ?? []).map((r) =>
            r.emoji === emoji
              ? { ...r, count: r.count + 1, reactedByMe: true }
              : r
          ),
        }));
        void emitToggle().then((res) => {
          if (!res.ok) {
            setMsg((m) => ({ ...m, reactions: prev }));
          }
        });
      };

      return (
        <MessageItem
          message={msg}
          isMe={false}
          onToggleReaction={handleToggle}
        />
      );
    }

    render(<OptimisticHarness />);

    // Initially count 1, not reactedByMe
    const beforeChip = screen.getByRole("button", { name: "👍 1 reaction" });
    expect(beforeChip.getAttribute("aria-pressed")).toBe("false");

    // Click -> optimistically shows count 2, including you
    fireEvent.click(beforeChip);
    const optimisticChip = screen.getByRole("button", {
      name: "👍 2 reactions, including you",
    });
    expect(optimisticChip.getAttribute("aria-pressed")).toBe("true");

    // Server rejects -> rolls back to count 1, not reactedByMe
    resolveAck({ ok: false, error: "Rate limited" });
    await waitFor(() => {
      const rolledBack = screen.getByRole("button", { name: "👍 1 reaction" });
      expect(rolledBack.getAttribute("aria-pressed")).toBe("false");
    });
  });
});
