// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import MessageAttachments from "@/components/chat/MessageAttachments";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageFeed from "@/components/chat/MessageFeed";
import MessageItem from "@/components/chat/MessageItem";
import RoomListItem from "@/components/chat/RoomListItem";
import type { ChatMessage, RoomMemberSummary } from "@/types/chat";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("UI-8a polish checks", () => {
  it("1. truncates long reply quote snippet to one line with full title and shows italic deleted fallback", () => {
    const longSnippet =
      "A very long quoted message with descenders g, j, p, q, y that must stay on one single line with ellipsis";
    const msg: ChatMessage = {
      id: "m-quote-1",
      type: "message",
      sender: "Maya",
      userId: "u-maya",
      content: "Got it!",
      roomId: "general",
      timestamp: "2026-12-02T10:00:00.000Z",
      replyTo: {
        id: "m-orig",
        senderName: "Alex",
        snippet: longSnippet,
      },
    };

    const { rerender } = render(
      <MessageItem
        message={msg}
        isMe={false}
        onJumpToMessage={vi.fn()}
      />
    );

    const quoteBtn = screen.getByRole("button", {
      name: "Jump to message from Alex",
    });
    expect(quoteBtn.getAttribute("title")).toBe(longSnippet);
    const snippetEl = within(quoteBtn).getByText(longSnippet);
    expect(snippetEl.className).toContain("truncate");
    expect(snippetEl.className).toContain("min-w-0");

    rerender(
      <MessageItem
        message={{
          ...msg,
          replyTo: { id: "m-orig", senderName: "Alex", snippet: "", deleted: true },
        }}
        isMe={false}
      />
    );
    const deletedEl = screen.getByText("Original message was deleted");
    expect(deletedEl.className).toContain("italic");
    expect(deletedEl.className).toContain("truncate");
  });

  it("2. excludes currentUserId from @mention autocomplete and shows 'No one else to mention' when solo (axe clean)", async () => {
    const selfOnly: RoomMemberSummary[] = [
      { userId: "u-me", username: "Alex", avatarColor: "#6366f1", avatarMode: "COLOR" },
    ];
    const withPeer: RoomMemberSummary[] = [
      ...selfOnly,
      { userId: "u-maya", username: "Maya", avatarColor: "#ec4899", avatarMode: "COLOR" },
    ];

    const { container, rerender } = render(
      <MessageComposer
        connected
        roomLabel="#general"
        currentUserId="u-me"
        mentionCandidates={withPeer}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const textarea = screen.getByPlaceholderText("Send a message");
    fireEvent.change(textarea, { target: { value: "@", selectionStart: 1 } });

    expect(screen.getByRole("option", { name: "Maya" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Alex" })).toBeNull();

    rerender(
      <MessageComposer
        connected
        roomLabel="#general"
        currentUserId="u-me"
        mentionCandidates={selfOnly}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const emptyStatus = screen.getByRole("status");
    expect(emptyStatus.textContent).toContain("No one else to mention");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("4. caps rendered attachments at 400x320 with object-contain and never upscales small images", () => {
    render(
      <MessageAttachments
        isMe={false}
        attachments={[
          {
            id: "att-small",
            url: "/api/attachments/att-small",
            fileName: "tiny.png",
            mime: "image/png",
            size: 1200,
            width: 120,
            height: 80,
          },
        ]}
      />
    );

    const smallBtn = screen.getByRole("button", { name: "Open image tiny.png" });
    expect(smallBtn.style.width).toBe("120px");
    expect(smallBtn.style.maxHeight).toBe("80px");
    const smallImg = screen.getByAltText("tiny.png");
    expect(smallImg.className).toContain("object-contain");

    cleanup();

    render(
      <MessageAttachments
        isMe={false}
        attachments={[
          {
            id: "att-large",
            url: "/api/attachments/att-large",
            fileName: "huge.png",
            mime: "image/png",
            size: 500_000,
            width: 1600,
            height: 1200,
          },
        ]}
      />
    );

    const largeBtn = screen.getByRole("button", { name: "Open image huge.png" });
    expect(largeBtn.style.width).toBe("400px");
    expect(largeBtn.style.maxHeight).toBe("300px");
  });

  it("5. constrains MessageFeed content to a centered max-w-[820px] column in channels and DMs", () => {
    const feedRef = createRef<HTMLDivElement>();
    const endRef = createRef<HTMLDivElement>();
    const { container } = render(
      <MessageFeed
        feedRef={feedRef}
        messagesEndRef={endRef}
        messages={[
          {
            id: "m-1",
            type: "message",
            sender: "Maya",
            userId: "u-maya",
            content: "Hello",
            roomId: "dm-1",
            timestamp: "2026-12-02T10:00:00.000Z",
          },
        ]}
        currentUserId="u-me"
        socketId="s-1"
        roomName="Maya"
        isPrivate={false}
        isDirect={true}
        hasMoreHistory={false}
        loadingMoreHistory={false}
        onScroll={vi.fn()}
        onLoadMore={vi.fn()}
      />
    );

    expect(container.querySelector(".max-w-\\[820px\\]")).toBeTruthy();
  });

  it("6. RoomListItem removes online-count badge and keeps unread + @ mention badges and sr-only text", () => {
    render(
      <RoomListItem
        room={{
          id: "general",
          name: "general",
          description: "",
          isPrivate: false,
          ownerId: null,
          userCount: 17,
        }}
        isActive={false}
        unreadCount={5}
        mentionCount={2}
        tabIndex={0}
        onSelectRoom={vi.fn()}
      />
    );

    expect(screen.queryByText(/online/i)).toBeNull();
    expect(screen.queryByText("17")).toBeNull();
    expect(screen.getByText("@")).toBeTruthy();
    expect(screen.getByText("5")).toBeTruthy();
    expect(screen.getByText(/5 unread, 2 mentions/i)).toBeTruthy();
  });

  it("7, 8, 9, 10. renders calmer mention highlight, toolbar separator before Delete, auto-flipping reaction picker, and own-group timestamp on status line", () => {
    const ownMsg: ChatMessage = {
      id: "m-own-1",
      type: "message",
      sender: "Alex",
      userId: "u-me",
      content: "Hello @Maya",
      mentionedUserIds: ["u-maya"],
      roomId: "general",
      timestamp: "2026-12-02T10:15:00.000Z",
    };

    const { container } = render(
      <MessageItem
        message={ownMsg}
        isMe={true}
        isLastInGroup={true}
        isLatestOwnMessage={true}
        showReadReceipts={true}
        isDirect={true}
        seenByReaders={[
          {
            userId: "u-maya",
            username: "Maya",
            avatarColor: "#ec4899",
            avatarImage: null,
            avatarMode: "COLOR",
            lastReadMessageId: "m-own-1",
            readAt: "2026-12-02T10:16:00.000Z",
          },
        ]}
        currentUserId="u-me"
        onReplyMessage={vi.fn()}
        onToggleReaction={vi.fn()}
        onEditMessage={vi.fn()}
        onRequestDeleteMessage={vi.fn()}
      />
    );

    // 8. Toolbar order: Reply, React, Copy, Edit, Delete + visual separator before Delete + danger focus class
    const toolbar = screen.getByRole("toolbar", { name: "Message actions" });
    const buttons = within(toolbar).getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Reply",
      "Add reaction",
      "Copy message",
      "Edit message",
      "Delete message",
    ]);
    const deleteBtn = buttons[4];
    expect(deleteBtn.className).toContain("focus-visible:text-danger-text");
    expect(deleteBtn.previousElementSibling?.getAttribute("aria-hidden")).toBe("true");

    // 9. Reaction picker flips below when near top edge (getBoundingClientRect returns top=0 in jsdom)
    fireEvent.click(buttons[1]);
    const picker = screen.getByRole("dialog", { name: "Choose a reaction" });
    expect(picker.getAttribute("data-placement")).toBe("bottom");
    fireEvent.keyDown(picker, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Choose a reaction" })).toBeNull();

    // 10. Own-message timestamp on the same status line as Seen
    expect(screen.getByText("Seen")).toBeTruthy();
    const times = container.querySelectorAll("time");
    expect(times.length).toBeGreaterThanOrEqual(1);

    // 7. Calmer mention-of-me highlight on other user's bubble
    cleanup();
    const otherMentionMsg: ChatMessage = {
      id: "m-other-1",
      type: "message",
      sender: "Maya",
      userId: "u-maya",
      content: "Hey @Alex check this",
      mentionedUserIds: ["u-me"],
      roomId: "general",
      timestamp: "2026-12-02T10:17:00.000Z",
    };
    const { container: otherContainer } = render(
      <MessageItem
        message={otherMentionMsg}
        isMe={false}
        currentUserId="u-me"
        mentionNamesById={{ "u-me": "Alex" }}
      />
    );
    expect(otherContainer.querySelector(".border-l-accent")).toBeTruthy();
    expect(otherContainer.querySelector(".border-accent-hover\\/60")).toBeNull();
  });
});
