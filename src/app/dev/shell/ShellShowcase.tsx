"use client";

import { useState } from "react";
import ChannelSidebar from "@/components/chat/ChannelSidebar";
import ConnectionBanner from "@/components/chat/ConnectionBanner";
import CreateRoomModal from "@/components/chat/CreateRoomModal";
import DeleteRoomDialog from "@/components/chat/DeleteRoomDialog";
import EditRoomModal from "@/components/chat/EditRoomModal";
import NewDmModal from "@/components/chat/NewDmModal";
import OnlineUsersSidebar from "@/components/chat/OnlineUsersSidebar";
import ProfileModal from "@/components/chat/ProfileModal";
import RoomHeader from "@/components/chat/RoomHeader";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import type {
  AvatarMode,
  DmSummary,
  DmUserSummary,
  OnlineUser,
  RoomSummary,
  RoomUnreadCount,
} from "@/types/chat";

const INITIAL_UNREAD_BY_ROOM: Record<string, RoomUnreadCount> = {
  general: { roomId: "general", unread: 4, mentions: 1 },
  "very-long-channel-name24": {
    roomId: "very-long-channel-name24",
    unread: 120,
    mentions: 2,
  },
  engineering: { roomId: "engineering", unread: 2, mentions: 0 },
  "dm-maya": { roomId: "dm-maya", unread: 3, mentions: 0 },
};

const INITIAL_DMS: DmSummary[] = [
  {
    id: "dm-maya",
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
    id: "dm-sarah",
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

const MOCK_SEARCHABLE_USERS: DmUserSummary[] = [
  { id: "u-maya", name: "Maya Lin", image: null, avatarColor: "#ec4899", avatarMode: "COLOR" },
  { id: "u-sarah", name: "Sarah Chen", image: null, avatarColor: "#10b981", avatarMode: "COLOR" },
  { id: "u-jordan", name: "Jordan Lee", image: null, avatarColor: "#f59e0b", avatarMode: "COLOR" },
];

const OWNER_ID = "dev-owner-1";

const THREE_ROOMS: RoomSummary[] = [
  {
    id: "general",
    name: "general",
    description: "Main lobby for everyone",
    isPrivate: false,
    ownerId: null,
    userCount: 12,
  },
  {
    id: "design-critique",
    name: "design-critique",
    description: "Weekly UI reviews and component feedback for PulseChat",
    isPrivate: true,
    ownerId: OWNER_ID,
    userCount: 4,
  },
  {
    id: "very-long-channel-name24",
    name: "very-long-channel-name24",
    description:
      "Stress-testing truncation on narrow 375px viewports with a very long room description",
    isPrivate: false,
    ownerId: OWNER_ID,
    userCount: 7,
  },
];

const FIFTEEN_ROOMS: RoomSummary[] = [
  ...THREE_ROOMS,
  { id: "engineering", name: "engineering", description: "Architecture and code", isPrivate: false, ownerId: null, userCount: 9 },
  { id: "frontend", name: "frontend", description: "React & Tailwind", isPrivate: false, ownerId: null, userCount: 5 },
  { id: "backend", name: "backend", description: "Node, Socket.IO, Postgres", isPrivate: false, ownerId: null, userCount: 3 },
  { id: "devops", name: "devops", description: "Docker & deployments", isPrivate: false, ownerId: null, userCount: 2 },
  { id: "security", name: "security", description: "AppSec & audits", isPrivate: true, ownerId: OWNER_ID, userCount: 2 },
  { id: "product", name: "product", description: "Roadmap & specs", isPrivate: false, ownerId: null, userCount: 6 },
  { id: "qa", name: "qa", description: "Testing & bug triage", isPrivate: false, ownerId: null, userCount: 1 },
  { id: "releases", name: "releases", description: "Changelog announcements", isPrivate: false, ownerId: null, userCount: 0 },
  { id: "incidents", name: "incidents", description: "Live incident response", isPrivate: true, ownerId: OWNER_ID, userCount: 1 },
  { id: "support", name: "support", description: "Customer issues", isPrivate: false, ownerId: null, userCount: 4 },
  { id: "random", name: "random", description: "Off-topic banter", isPrivate: false, ownerId: null, userCount: 8 },
  { id: "watercooler", name: "watercooler", description: "Casual chat", isPrivate: false, ownerId: null, userCount: 0 },
];

const MOCK_ONLINE: OnlineUser[] = [
  {
    id: "s-1",
    userId: OWNER_ID,
    username: "Alex Rivera",
    avatarColor: "#6366f1",
    avatarImage: null,
    avatarMode: "COLOR",
  },
  {
    id: "s-2",
    userId: "u-maya",
    username: "Maya Lin",
    avatarColor: "#ec4899",
    avatarImage: null,
    avatarMode: "COLOR",
  },
  {
    id: "s-3",
    userId: "u-sarah",
    username: "Sarah Chen",
    avatarColor: "#10b981",
    avatarImage: null,
    avatarMode: "COLOR",
  },
];

export default function ShellShowcase() {
  const [connected, setConnected] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [isOwner, setIsOwner] = useState(true);
  const [manyRooms, setManyRooms] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [currentRoomId, setCurrentRoomId] = useState("design-critique");

  const [roomsDrawerOpen, setRoomsDrawerOpen] = useState(false);
  const [usersDrawerOpen, setUsersDrawerOpen] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [dms, setDms] = useState<DmSummary[]>(INITIAL_DMS);
  const [dmSearchMode, setDmSearchMode] = useState<"normal" | "empty" | "error">("normal");

  const [username, setUsername] = useState("Alex Rivera");
  const [avatarColor, setAvatarColor] = useState("#6366f1");
  const [avatarMode, setAvatarMode] = useState<AvatarMode>("COLOR");
  const [readReceipts, setReadReceipts] = useState(true);
  const [hasOAuthPhoto, setHasOAuthPhoto] = useState(true);
  const [unreadByRoom, setUnreadByRoom] = useState<
    Record<string, RoomUnreadCount>
  >(INITIAL_UNREAD_BY_ROOM);

  const rooms = manyRooms ? FIFTEEN_ROOMS : THREE_ROOMS;
  const activeDm = dms.find((d) => d.id === currentRoomId) ?? null;
  const activeRoom = rooms.find((r) => r.id === currentRoomId) ?? rooms[0];

  return (
    <div className="min-h-dvh bg-canvas text-text flex flex-col">
      <header className="border-b border-border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-semibold text-text">
            PulseChat —{" "}
            <span className="font-mono text-accent-text">/dev/shell</span>{" "}
            Fixture
          </h1>
          <p className="text-xs text-text-muted">
            Inspection harness for sidebars, drawers, RoomHeader,
            ConnectionBanner, and all 4 modals.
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
            variant={loadingUsers ? "primary" : "secondary"}
            onClick={() => setLoadingUsers((v) => !v)}
          >
            Presence: {loadingUsers ? "Loading (–)" : "Loaded"}
          </Button>
          <Button
            size="sm"
            variant={isOwner ? "primary" : "secondary"}
            onClick={() => setIsOwner((v) => !v)}
          >
            Role: {isOwner ? "Owner" : "Member"}
          </Button>
          <Button
            size="sm"
            variant={manyRooms ? "primary" : "secondary"}
            onClick={() => setManyRooms((v) => !v)}
          >
            Rooms: {manyRooms ? "15 (filter on)" : "3"}
          </Button>
          <Button
            size="sm"
            variant={narrow ? "primary" : "secondary"}
            onClick={() => setNarrow((v) => !v)}
          >
            {narrow ? "375px Mobile" : "Desktop"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setHasOAuthPhoto((v) => !v)}
          >
            OAuth Photo: {hasOAuthPhoto ? "Yes" : "None"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setCreateOpen(true)}
          >
            Create Modal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setEditOpen(true)}
          >
            Edit Modal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setDeleteOpen(true)}
          >
            Delete Modal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setUnreadByRoom((prev) =>
                Object.values(prev).some((u) => u.unread > 0)
                  ? {}
                  : INITIAL_UNREAD_BY_ROOM
              )
            }
          >
            Toggle Unreads
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setNewDmOpen(true)}
          >
            New DM Modal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setDmSearchMode((m) =>
                m === "normal" ? "empty" : m === "empty" ? "error" : "normal"
              )
            }
          >
            DM Search: {dmSearchMode}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setDms((prev) => (prev.length > 0 ? [] : INITIAL_DMS))
            }
          >
            DMs: {dms.length > 0 ? "Populated" : "Empty"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setProfileOpen(true)}
          >
            Profile Modal
          </Button>
        </div>
      </header>

      <div className="flex-1 flex justify-center p-4 overflow-hidden">
        <div
          className={cn(
            "flex h-[calc(100dvh-7.5rem)] rounded-card border border-border bg-canvas overflow-hidden transition-all duration-base",
            narrow ? "w-[375px]" : "w-full max-w-6xl"
          )}
        >
          <ChannelSidebar
            open={roomsDrawerOpen}
            onClose={() => setRoomsDrawerOpen(false)}
            rooms={rooms}
            dms={dms}
            currentRoomId={activeDm ? activeDm.id : activeRoom.id}
            unreadByRoom={unreadByRoom}
            onSelectRoom={(id) => {
              setCurrentRoomId(id);
              setRoomsDrawerOpen(false);
            }}
            onOpenCreateRoom={() => setCreateOpen(true)}
            onOpenNewDm={() => setNewDmOpen(true)}
            onMarkAllRead={() => setUnreadByRoom({})}
            username={username}
            avatarColor={avatarColor}
            avatarImage={
              hasOAuthPhoto ? "https://avatars.githubusercontent.com/u/1?v=4" : null
            }
            avatarMode={avatarMode}
            connected={connected}
            canEditProfile={true}
            onOpenProfile={() => setProfileOpen(true)}
            onLeave={() => {}}
          />

          <main className="flex-1 flex flex-col min-w-0 bg-canvas">
            <RoomHeader
              activeRoom={activeDm ? undefined : activeRoom}
              activeDm={activeDm}
              currentRoomId={activeDm ? activeDm.id : activeRoom.id}
              isRoomOwner={!activeDm && isOwner}
              canEditRoom={true}
              canDeleteRoom={true}
              onlineCount={MOCK_ONLINE.length}
              connected={connected}
              loadingUsers={loadingUsers}
              onOpenRoomsDrawer={() => setRoomsDrawerOpen(true)}
              onOpenEditRoom={() => setEditOpen(true)}
              onOpenDeleteRoom={() => setDeleteOpen(true)}
              onHideDm={
                activeDm
                  ? () => {
                      setDms((prev) => prev.filter((d) => d.id !== activeDm.id));
                      setCurrentRoomId("general");
                    }
                  : undefined
              }
              onToggleUsersDrawer={() => setUsersDrawerOpen((v) => !v)}
            />

            <ConnectionBanner connected={connected} />

            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div className="space-y-2 max-w-sm">
                <p className="text-sm font-medium text-text">
                  {activeDm ? "Direct message: " : "Active room: "}
                  <span className="font-mono text-accent-text">
                    {activeDm
                      ? `${activeDm.peer.name} (${activeDm.peer.online ? "Online" : "Offline"})`
                      : activeRoom.isPrivate
                        ? activeRoom.name
                        : `#${activeRoom.name}`}
                  </span>
                </p>
                <p className="text-xs text-text-muted">
                  Use the toolbar above to inspect modals, connection states,
                  room filtering, DM states, owner actions, and mobile drawers.
                </p>
              </div>
            </div>
          </main>

          {!activeDm && (
            <OnlineUsersSidebar
              open={usersDrawerOpen}
              onClose={() => setUsersDrawerOpen(false)}
              onlineUsers={MOCK_ONLINE}
              socketId="s-1"
            />
          )}
        </div>
      </div>

      <CreateRoomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreateRoom={async () => null}
      />
      <NewDmModal
        open={newDmOpen}
        onClose={() => setNewDmOpen(false)}
        onSearchUsers={async (q) => {
          if (dmSearchMode === "error") {
            return { ok: false, error: "Search service unavailable." };
          }
          if (dmSearchMode === "empty") {
            return { ok: true, users: [] };
          }
          const lower = q.toLowerCase();
          return {
            ok: true,
            users: MOCK_SEARCHABLE_USERS.filter((u) =>
              u.name.toLowerCase().includes(lower)
            ),
          };
        }}
        onStartDm={async (uid) => {
          const found = MOCK_SEARCHABLE_USERS.find((u) => u.id === uid);
          if (!found) return "Cannot start this conversation.";
          const id = `dm-${found.id}`;
          setDms((prev) => {
            if (prev.some((d) => d.id === id)) return prev;
            return [
              {
                id,
                peer: { ...found, online: true },
                lastMessageAt: null,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ];
          });
          setCurrentRoomId(id);
          return null;
        }}
      />
      <EditRoomModal
        open={editOpen}
        room={activeRoom}
        onClose={() => setEditOpen(false)}
        onEditRoom={async () => null}
      />
      <DeleteRoomDialog
        open={deleteOpen}
        room={activeRoom}
        onClose={() => setDeleteOpen(false)}
        onDeleteRoom={async () => null}
      />
      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        initialName={username}
        initialColor={avatarColor}
        initialAvatarMode={avatarMode}
        initialReadReceipts={readReceipts}
        avatarImage={
          hasOAuthPhoto ? "https://avatars.githubusercontent.com/u/1?v=4" : null
        }
        onUpdateProfile={async (nextName, nextColor, nextMode, nextReceipts) => {
          setUsername(nextName);
          setAvatarColor(nextColor);
          setAvatarMode(nextMode);
          if (nextReceipts !== undefined) setReadReceipts(nextReceipts);
          return null;
        }}
      />
    </div>
  );
}
