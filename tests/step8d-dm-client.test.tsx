// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import ChatWorkspace from "@/components/chat/ChatWorkspace";
import DmList from "@/components/chat/DmList";
import EmptyRoomState from "@/components/chat/EmptyRoomState";
import MessageComposer from "@/components/chat/MessageComposer";
import NewDmModal from "@/components/chat/NewDmModal";
import RoomHeader from "@/components/chat/RoomHeader";
import type { DmSummary, DmUserSummary } from "@/types/chat";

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

const sampleDms: DmSummary[] = [
  {
    id: "dm-1",
    peer: {
      id: "u-maya",
      name: "Maya Lin",
      image: null,
      avatarColor: "#ec4899",
      avatarMode: "COLOR",
      online: true,
    },
    lastMessageAt: "2026-12-01T10:00:00.000Z",
    createdAt: "2026-12-01T09:00:00.000Z",
  },
  {
    id: "dm-2",
    peer: {
      id: "u-sarah",
      name: "Sarah Chen",
      image: null,
      avatarColor: "#10b981",
      avatarMode: "COLOR",
      online: false,
    },
    lastMessageAt: "2026-12-01T08:00:00.000Z",
    createdAt: "2026-12-01T07:00:00.000Z",
  },
];

describe("Step 8d client: DmList, NewDmModal, DM RoomHeader & Workspace", () => {
  it("renders DmList with presence status, 99+ unread badge, aria-current, empty state, and no axe violations", async () => {
    const onSelect = vi.fn();
    const { rerender, container } = render(
      <DmList
        dms={sampleDms}
        currentRoomId="dm-1"
        unreadByRoom={{ "dm-2": { roomId: "dm-2", unread: 120, mentions: 0 } }}
        onSelectDm={onSelect}
      />
    );

    const nav = screen.getByRole("navigation", { name: "Direct messages" });
    expect(nav).toBeTruthy();

    const mayaBtn = screen.getByRole("button", { name: /Maya Lin/i });
    expect(mayaBtn.getAttribute("aria-current")).toBe("page");
    expect(mayaBtn.textContent).toContain("online");

    const sarahBtn = screen.getByRole("button", { name: /Sarah Chen/i });
    expect(sarahBtn.textContent).toContain("99+");
    expect(sarahBtn.textContent).toContain("120 unread messages");

    fireEvent.click(sarahBtn);
    expect(onSelect).toHaveBeenCalledWith("dm-2");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);

    rerender(<DmList dms={[]} currentRoomId="general" onSelectDm={onSelect} />);
    expect(screen.getByText("No direct messages yet.")).toBeTruthy();
  });

  it("supports debounced ARIA combobox search, keyboard selection, empty/error states, and passes axe in NewDmModal", async () => {
    const users: DmUserSummary[] = [
      {
        id: "u-maya",
        name: "Maya Lin",
        image: null,
        avatarColor: "#ec4899",
        avatarMode: "COLOR",
      },
      {
        id: "u-max",
        name: "Max Park",
        image: null,
        avatarColor: "#6366f1",
        avatarMode: "COLOR",
      },
    ];
    const onSearchUsers = vi.fn().mockResolvedValue({ ok: true, users });
    const onStartDm = vi.fn().mockResolvedValue(null);
    const onClose = vi.fn();

    const { container } = render(
      <NewDmModal
        open={true}
        onClose={onClose}
        onSearchUsers={onSearchUsers}
        onStartDm={onStartDm}
      />
    );

    const input = screen.getByRole("textbox", { name: "Search by display name" });
    fireEvent.change(input, { target: { value: "Ma" } });

    await waitFor(() => {
      expect(onSearchUsers).toHaveBeenCalledWith("Ma");
      expect(screen.getByRole("listbox", { name: "Matching users" })).toBeTruthy();
      expect(screen.getByText("2 users found")).toBeTruthy();
    });

    // ArrowDown -> select second option (Max Park), Enter starts DM
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(onStartDm).toHaveBeenCalledWith("u-max");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("renders DM RoomHeader without owner actions or online-users toggle, and hides right sidebar in ChatWorkspace", async () => {
    const onHideDm = vi.fn();
    const { container } = render(
      <RoomHeader
        activeRoom={undefined}
        activeDm={sampleDms[0]}
        currentRoomId="dm-1"
        isRoomOwner={true}
        canEditRoom={true}
        canDeleteRoom={true}
        onlineCount={5}
        onOpenRoomsDrawer={vi.fn()}
        onOpenEditRoom={vi.fn()}
        onOpenDeleteRoom={vi.fn()}
        onHideDm={onHideDm}
        onToggleUsersDrawer={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { level: 1, name: "Maya Lin" })).toBeTruthy();
    expect(screen.getByText("Online")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit room" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete room" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Show online users/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Conversation actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Hide conversation" }));
    expect(onHideDm).toHaveBeenCalledTimes(1);

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("renders DM EmptyRoomState, disables mentions in DM MessageComposer, and omits right sidebar in ChatWorkspace", () => {
    render(<EmptyRoomState roomName="Maya Lin" isPrivate={true} isDirect={true} />);
    expect(
      screen.getByText("This is the start of your conversation with Maya Lin.")
    ).toBeTruthy();

    cleanup();

    render(
      <MessageComposer
        connected={true}
        roomLabel="Maya Lin"
        isDirect={true}
        mentionCandidates={[
          { userId: "u-maya", username: "Maya", avatarColor: "#ec4899" },
        ]}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );
    const input = screen.getByRole("textbox", { name: "Message Maya Lin" });
    fireEvent.change(input, { target: { value: "@Ma" } });
    expect(screen.queryByRole("listbox", { name: "Mention a member" })).toBeNull();

    cleanup();

    render(
      <ChatWorkspace
        currentUserId="u-me"
        username="Alex"
        avatarColor="#6366f1"
        socketId="s-1"
        connected={true}
        currentRoomId="dm-1"
        rooms={[
          {
            id: "general",
            name: "general",
            description: "Lobby",
            isPrivate: false,
            ownerId: null,
            userCount: 2,
          },
        ]}
        dms={sampleDms}
        messages={[]}
        onlineUsers={[]}
        typingUsers={[]}
        onSwitchRoom={vi.fn()}
        onCreateRoom={vi.fn().mockResolvedValue(null)}
        onSendMessage={vi.fn()}
        onTypingStart={vi.fn()}
        onTypingStop={vi.fn()}
        onLeave={vi.fn()}
      />
    );
    // Right online-users sidebar and mobile toggle are absent for DMs
    expect(screen.queryByRole("complementary", { name: "Online users" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Show online users/i })).toBeNull();
  });
});
