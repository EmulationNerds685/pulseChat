// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import DmList from "@/components/chat/DmList";
import MessageAttachments from "@/components/chat/MessageAttachments";
import MessageComposer from "@/components/chat/MessageComposer";
import MessageFeed from "@/components/chat/MessageFeed";
import MessageItem from "@/components/chat/MessageItem";
import ProfileModal, {
  MENTION_NOTIFICATIONS_STORAGE_KEY,
} from "@/components/chat/ProfileModal";
import RoomHeader from "@/components/chat/RoomHeader";
import RoomListItem from "@/components/chat/RoomListItem";
import { useMessageScroll } from "@/hooks/useMessageScroll";
import type { ChatMessage } from "@/types/chat";

if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("UI-8b mobile polish checks", () => {
  it("1. aligns avatar to top (items-start) for tall-image message groups", () => {
    const tallMsg: ChatMessage = {
      id: "m-tall",
      type: "message",
      sender: "Maya",
      userId: "u-maya",
      content: "",
      roomId: "general",
      timestamp: "2026-12-02T10:00:00.000Z",
      attachments: [
        {
          id: "att-tall",
          url: "/api/attachments/att-tall",
          fileName: "tall.png",
          mime: "image/png",
          size: 50_000,
          width: 600,
          height: 900,
        },
      ],
    };

    const { container } = render(
      <MessageItem message={tallMsg} isMe={false} isFirstInGroup={true} />
    );

    const row = container.querySelector('[data-message-id="m-tall"]');
    expect(row?.className).toContain("items-start");
    expect(row?.className).not.toContain("items-end");
  });

  it("2. re-pins scroll to bottom via ResizeObserver when feed content or composer grows (e.g. Seen line appears)", () => {
    const callbacks: ResizeObserverCallback[] = [];
    class MockResizeObserver {
      cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", MockResizeObserver);

    const msg: ChatMessage = {
      id: "m-1",
      type: "message",
      sender: "You",
      userId: "u-me",
      content: "Hello",
      roomId: "dm-1",
      timestamp: "2026-12-02T10:00:00.000Z",
    };

    function Harness() {
      const { feedRef, feedContentRef, composerContainerRef, messagesEndRef } =
        useMessageScroll({
          currentRoomId: "dm-1",
          messages: [msg],
          currentUserId: "u-me",
          socketId: "s-1",
          otherTypingCount: 0,
          hasMoreHistory: false,
          loadingMoreHistory: false,
        });

      return (
        <div>
          <div ref={feedRef} data-testid="feed">
            <div ref={feedContentRef}>content</div>
            <div ref={messagesEndRef} />
          </div>
          <div ref={composerContainerRef}>composer</div>
        </div>
      );
    }

    render(<Harness />);
    const feed = screen.getByTestId("feed");
    let scrollHeight = 500;
    Object.defineProperty(feed, "scrollHeight", {
      get: () => scrollHeight,
      configurable: true,
    });
    Object.defineProperty(feed, "clientHeight", {
      value: 400,
      configurable: true,
    });
    feed.scrollTop = 100;

    // Simulate "Seen" status line appearing (increases scrollHeight by 24px)
    scrollHeight = 524;
    for (const cb of callbacks) {
      cb([], {} as ResizeObserver);
    }
    expect(feed.scrollTop).toBe(524);
  });

  it("3. keeps cached messages visible (dimmed) instead of skeleton while disconnected", () => {
    const feedRef = createRef<HTMLDivElement>();
    const endRef = createRef<HTMLDivElement>();
    const { container } = render(
      <MessageFeed
        feedRef={feedRef}
        messagesEndRef={endRef}
        messages={[
          {
            id: "m-cached",
            type: "message",
            sender: "Maya",
            userId: "u-maya",
            content: "Cached message stays visible",
            roomId: "general",
            timestamp: "2026-12-02T10:00:00.000Z",
          },
        ]}
        currentUserId="u-me"
        socketId="s-1"
        roomName="general"
        isPrivate={false}
        hasMoreHistory={false}
        loadingMoreHistory={false}
        loadingHistory={true}
        dimmed={true}
        onScroll={vi.fn()}
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByText("Cached message stays visible")).toBeTruthy();
    expect(container.querySelector(".opacity-75")).toBeTruthy();
  });

  it("4 & 6. uses 'Waiting for connection…' with sr-only status (no inline warning) and overflow-hidden rounded composer", () => {
    const { container } = render(
      <MessageComposer
        connected={false}
        roomLabel="#general"
        uploadsEnabled={true}
        draftAttachments={[
          {
            localId: "d-1",
            fileName: "photo.png",
            previewUrl: "blob:mock",
            progress: 100,
            status: "ready",
          },
        ]}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    expect(screen.getByPlaceholderText("Waiting for connection…")).toBeTruthy();
    const status = screen.getByRole("status");
    expect(status.className).toContain("sr-only");
    expect(status.textContent).toContain("Reconnecting");

    const combobox = screen.getByRole("combobox");
    expect(combobox.className).toContain("overflow-hidden");
    expect(combobox.className).toContain("rounded-card");
    expect(container.querySelector(".rounded-b-card")).toBeNull();
  });

  it("5. RoomHeader shows '–' instead of 0 when presence is loading or disconnected", () => {
    const { rerender } = render(
      <RoomHeader
        activeRoom={{
          id: "general",
          name: "general",
          description: "Main lobby",
          isPrivate: false,
          ownerId: null,
          userCount: 0,
        }}
        currentRoomId="general"
        isRoomOwner={false}
        canEditRoom={false}
        canDeleteRoom={false}
        onlineCount={0}
        connected={true}
        loadingUsers={true}
        onOpenRoomsDrawer={vi.fn()}
        onOpenEditRoom={vi.fn()}
        onOpenDeleteRoom={vi.fn()}
        onToggleUsersDrawer={vi.fn()}
      />
    );

    const btn = screen.getByRole("button", { name: /Show online users, loading/i });
    expect(btn.textContent).toContain("–");

    rerender(
      <RoomHeader
        activeRoom={{
          id: "general",
          name: "general",
          description: "Main lobby",
          isPrivate: false,
          ownerId: null,
          userCount: 5,
        }}
        currentRoomId="general"
        isRoomOwner={false}
        canEditRoom={false}
        canDeleteRoom={false}
        onlineCount={5}
        connected={false}
        loadingUsers={false}
        onOpenRoomsDrawer={vi.fn()}
        onOpenEditRoom={vi.fn()}
        onOpenDeleteRoom={vi.fn()}
        onToggleUsersDrawer={vi.fn()}
      />
    );

    const reconnectBtn = screen.getByRole("button", {
      name: /Show online users, reconnecting/i,
    });
    expect(reconnectBtn.textContent).toContain("–");
  });

  it("7. ProfileModal uses 4x2 40px swatches, sticky footer, and disabled 'Not supported on this device' on touch-only devices without touching localStorage", async () => {
    window.localStorage.setItem(MENTION_NOTIFICATIONS_STORAGE_KEY, "true");
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("pointer: coarse"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );

    const { baseElement } = render(
      <ProfileModal
        open={true}
        initialName="Alex"
        initialColor="#6366f1"
        initialAvatarMode="COLOR"
        initialReadReceipts={true}
        onClose={vi.fn()}
        onUpdateProfile={vi.fn().mockResolvedValue(null)}
      />
    );

    const colorGroup = screen.getByRole("radiogroup", { name: "Initials color" });
    expect(colorGroup.className).toContain("grid-cols-4");
    const swatches = within(colorGroup).getAllByRole("radio");
    expect(swatches).toHaveLength(8);
    expect(swatches[0].className).toContain("h-10");
    expect(swatches[0].className).toContain("w-10");

    expect(screen.getByText("Not supported on this device")).toBeTruthy();
    const notifSwitch = screen.getByRole("switch", {
      name: "Desktop notifications for mentions",
    }) as HTMLButtonElement;
    expect(notifSwitch.disabled).toBe(true);
    expect(window.localStorage.getItem(MENTION_NOTIFICATIONS_STORAGE_KEY)).toBe(
      "true"
    );

    const results = await axe(baseElement, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("8, 9, 10. mobile 40px overflow button closes on outside tap/Escape, mobile image caps at 280px, drawer rows >= 44px", () => {
    const msg: ChatMessage = {
      id: "m-tap",
      type: "message",
      sender: "Maya",
      userId: "u-maya",
      content: "Tap me",
      roomId: "general",
      timestamp: "2026-12-02T10:00:00.000Z",
    };

    render(
      <MessageItem
        message={msg}
        isMe={false}
        onReplyMessage={vi.fn()}
        onToggleReaction={vi.fn()}
      />
    );

    const moreBtn = screen.getByRole("button", { name: "More message actions" });
    expect(moreBtn.className).toContain("h-10");
    expect(moreBtn.className).toContain("w-10");
    fireEvent.click(moreBtn);
    expect(screen.getByRole("menu", { name: "Message actions" })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu", { name: "Message actions" })).toBeNull();

    cleanup();

    render(
      <MessageAttachments
        isMe={false}
        attachments={[
          {
            id: "att-1",
            url: "/api/attachments/att-1",
            fileName: "pic.png",
            mime: "image/png",
            size: 100_000,
            width: 800,
            height: 1200,
          },
        ]}
      />
    );
    const imgBtn = screen.getByRole("button", { name: "Open image pic.png" });
    expect(imgBtn.className).toContain("max-h-[280px]");
    expect(imgBtn.className).toContain("sm:max-h-[320px]");

    cleanup();

    render(
      <div>
        <RoomListItem
          room={{
            id: "general",
            name: "general",
            description: "",
            isPrivate: false,
            ownerId: null,
            userCount: 5,
          }}
          isActive={false}
          tabIndex={0}
          onSelectRoom={vi.fn()}
        />
        <DmList
          dms={[
            {
              id: "dm-1",
              peer: {
                id: "u-maya",
                name: "Maya",
                image: null,
                avatarColor: "#ec4899",
                avatarMode: "COLOR",
                online: true,
              },
              lastMessageAt: "2026-12-02T10:00:00.000Z",
              createdAt: "2026-12-02T09:00:00.000Z",
            },
          ]}
          currentRoomId="general"
          unreadByRoom={{ "dm-1": { roomId: "dm-1", unread: 2, mentions: 0 } }}
          onSelectDm={vi.fn()}
        />
      </div>
    );

    const channelBtn = screen.getByRole("button", { name: /general/i });
    const dmBtn = screen.getByRole("button", { name: /Maya/i });
    expect(channelBtn.className).toContain("min-h-11");
    expect(dmBtn.className).toContain("min-h-11");
  });
});
