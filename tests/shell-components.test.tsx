// @vitest-environment jsdom
import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConnectionBanner from "@/components/chat/ConnectionBanner";
import CreateRoomModal from "@/components/chat/CreateRoomModal";
import DeleteRoomDialog from "@/components/chat/DeleteRoomDialog";
import ProfileModal from "@/components/chat/ProfileModal";
import RoomHeader from "@/components/chat/RoomHeader";
import RoomList from "@/components/chat/RoomList";
import UserAvatar from "@/components/chat/UserAvatar";
import { slugifyRoomName } from "@/lib/roomSlug";
import type { RoomSummary } from "@/types/chat";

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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const SAMPLE_ROOM: RoomSummary = {
  id: "design-critique",
  name: "design-critique",
  description: "Weekly UI reviews",
  isPrivate: true,
  ownerId: "u-owner",
  userCount: 3,
};

describe("slugifyRoomName", () => {
  it("normalizes room names identically to server rules", () => {
    expect(slugifyRoomName("  Design Critique! ")).toBe("design-critique");
    expect(slugifyRoomName("React_19   & Next")).toBe("react_19-next");
    expect(slugifyRoomName("a".repeat(40))).toHaveLength(24);
    expect(slugifyRoomName("!!!")).toBe("");
  });
});

describe("CreateRoomModal", () => {
  it("opens, previews slugified name, closes on Escape, and restores focus", () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open create
          </button>
          <CreateRoomModal
            open={open}
            onClose={() => setOpen(false)}
            onCreateRoom={async () => null}
          />
        </>
      );
    }

    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Open create" });
    trigger.focus();
    fireEvent.click(trigger);

    expect(screen.getByRole("dialog")).toBeTruthy();

    const nameInput = screen.getByLabelText("Room name") as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: "UI Review!" } });
    expect(screen.getByText("#ui-review")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("DeleteRoomDialog", () => {
  it("requires typing exact room name to enable delete and shows server errors", async () => {
    const onDeleteRoom = vi
      .fn()
      .mockResolvedValue("Forbidden: only the room owner can delete this room.");
    const onClose = vi.fn();

    render(
      <DeleteRoomDialog
        open={true}
        room={SAMPLE_ROOM}
        onDeleteRoom={onDeleteRoom}
        onClose={onClose}
      />
    );

    const deleteBtn = screen.getByRole("button", {
      name: "Delete room",
    }) as HTMLButtonElement;
    expect(deleteBtn.disabled).toBe(true);

    const confirmInput = screen.getByLabelText(
      "Type design-critique to confirm"
    );
    fireEvent.change(confirmInput, { target: { value: "design-crit" } });
    expect(deleteBtn.disabled).toBe(true);

    fireEvent.change(confirmInput, { target: { value: "design-critique" } });
    expect(deleteBtn.disabled).toBe(false);

    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(onDeleteRoom).toHaveBeenCalledWith("design-critique");
      expect(
        screen.getByText(
          "Forbidden: only the room owner can delete this room."
        )
      ).toBeTruthy();
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("ProfileModal", () => {
  it("switches between PHOTO and COLOR modes and enables swatches only in COLOR mode", async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue(null);
    const onClose = vi.fn();

    render(
      <ProfileModal
        open={true}
        onClose={onClose}
        initialName="Alex"
        initialColor="#6366f1"
        initialAvatarMode="PHOTO"
        avatarImage="https://avatars.githubusercontent.com/u/1?v=4"
        onUpdateProfile={onUpdateProfile}
      />
    );

    const emeraldSwatch = screen.getByRole("radio", {
      name: "Emerald",
    }) as HTMLButtonElement;
    expect(emeraldSwatch.disabled).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: "Color initials" }));
    expect(emeraldSwatch.disabled).toBe(false);

    fireEvent.click(emeraldSwatch);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(onUpdateProfile).toHaveBeenCalledWith(
        "Alex",
        "#10b981",
        "COLOR",
        true
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("hides the OAuth photo option when user has no avatar image", () => {
    render(
      <ProfileModal
        open={true}
        onClose={vi.fn()}
        initialName="Alex"
        initialColor="#6366f1"
        initialAvatarMode="PHOTO"
        avatarImage={null}
        onUpdateProfile={vi.fn().mockResolvedValue(null)}
      />
    );

    expect(screen.queryByRole("radio", { name: "OAuth photo" })).toBeNull();
    const indigoSwatch = screen.getByRole("radio", {
      name: "Indigo",
    }) as HTMLButtonElement;
    expect(indigoSwatch.disabled).toBe(false);
  });
});

describe("UserAvatar mode logic", () => {
  it("renders photo only when avatarMode is PHOTO and image exists", () => {
    const { container, rerender } = render(
      <UserAvatar
        name="Alex Rivera"
        color="#6366f1"
        image="https://avatars.githubusercontent.com/u/1?v=4"
        avatarMode="PHOTO"
      />
    );
    expect(container.querySelector("img")).not.toBeNull();

    rerender(
      <UserAvatar
        name="Alex Rivera"
        color="#6366f1"
        image="https://avatars.githubusercontent.com/u/1?v=4"
        avatarMode="COLOR"
      />
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("AR")).toBeTruthy();

    rerender(
      <UserAvatar
        name="Alex Rivera"
        color="#6366f1"
        image={null}
        avatarMode="PHOTO"
      />
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("AR")).toBeTruthy();
  });
});

describe("ConnectionBanner", () => {
  it("stays hidden when initially connected, shows warning on disconnect, and shows Back online briefly on recovery", () => {
    vi.useFakeTimers();

    const { rerender } = render(
      <ConnectionBanner connected={true} recoveryDurationMs={2000} />
    );
    expect(screen.queryByText("Reconnecting to server…")).toBeNull();
    expect(screen.queryByText("Back online")).toBeNull();

    rerender(<ConnectionBanner connected={false} recoveryDurationMs={2000} />);
    expect(screen.getByText("Reconnecting to server…")).toBeTruthy();

    rerender(<ConnectionBanner connected={true} recoveryDurationMs={2000} />);
    expect(screen.queryByText("Reconnecting to server…")).toBeNull();
    expect(screen.getByText("Back online")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByText("Back online")).toBeNull();
  });
});

describe("RoomList filter & RoomHeader", () => {
  it("shows filter input only when there are more than 8 rooms and filters by name", () => {
    const fewRooms: RoomSummary[] = Array.from({ length: 8 }, (_, i) => ({
      id: `room-${i}`,
      name: `room-${i}`,
      description: "",
      isPrivate: false,
      ownerId: null,
      userCount: 1,
    }));

    const { rerender } = render(
      <RoomList
        rooms={fewRooms}
        currentRoomId="room-0"
        onSelectRoom={vi.fn()}
      />
    );
    expect(screen.queryByLabelText("Filter rooms")).toBeNull();

    const manyRooms: RoomSummary[] = [
      ...fewRooms,
      {
        id: "design-critique",
        name: "design-critique",
        description: "UI reviews",
        isPrivate: true,
        ownerId: "u-1",
        userCount: 2,
      },
    ];

    rerender(
      <RoomList
        rooms={manyRooms}
        currentRoomId="room-0"
        onSelectRoom={vi.fn()}
      />
    );
    const filterInput = screen.getByLabelText("Filter rooms");
    fireEvent.change(filterInput, { target: { value: "critique" } });

    expect(screen.getByText("design-critique")).toBeTruthy();
    expect(screen.queryByText("room-0")).toBeNull();
  });

  it("renders accessible online-users toggle label and owner overflow menu trigger", () => {
    render(
      <RoomHeader
        activeRoom={SAMPLE_ROOM}
        currentRoomId="design-critique"
        isRoomOwner={true}
        canEditRoom={true}
        canDeleteRoom={true}
        onlineCount={5}
        onOpenRoomsDrawer={vi.fn()}
        onOpenEditRoom={vi.fn()}
        onOpenDeleteRoom={vi.fn()}
        onToggleUsersDrawer={vi.fn()}
      />
    );

    expect(
      screen.getByRole("button", { name: "Show online users, 5 online" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Room actions" })).toBeTruthy();
  });
});
