import { useCallback, type MutableRefObject } from "react";
import { switchRoomWithAck } from "@/lib/chatActions";
import { getSocket } from "@/lib/socket";
import {
  createRoomSchema,
  deleteRoomSchema,
  editRoomSchema,
  formatZodError,
} from "@/types/schemas";

interface UseRoomActionsOptions {
  currentRoomId: string;
  currentRoomRef: MutableRefObject<string>;
  onRoomOptimisticSwitch: (targetRoomId: string) => void;
  onRoomRevert: (previousRoomId: string) => void;
  onNotice: (message: string | null) => void;
}

export function useRoomActions({
  currentRoomId,
  currentRoomRef,
  onRoomOptimisticSwitch,
  onRoomRevert,
  onNotice,
}: UseRoomActionsOptions) {
  const handleSwitchRoom = useCallback(
    (roomId: string) => {
      if (roomId === currentRoomId) return;
      const socket = getSocket();
      const previousRoomId = currentRoomId;
      onNotice(null);
      switchRoomWithAck({
        socket,
        previousRoomId,
        targetRoomId: roomId,
        onOptimisticSwitch: (targetId) => {
          currentRoomRef.current = targetId;
          onRoomOptimisticSwitch(targetId);
        },
        onRevert: (prevId) => {
          currentRoomRef.current = prevId;
          onRoomRevert(prevId);
        },
        onError: (msg) => {
          onNotice(msg);
        },
      });
    },
    [
      currentRoomId,
      currentRoomRef,
      onRoomOptimisticSwitch,
      onRoomRevert,
      onNotice,
    ]
  );

  const handleCreateRoom = useCallback(
    (
      name: string,
      description: string,
      isPrivate: boolean
    ): Promise<string | null> => {
      const parsed = createRoomSchema.safeParse({
        name,
        description,
        isPrivate,
      });
      if (!parsed.success) {
        return Promise.resolve(formatZodError(parsed.error));
      }
      return new Promise((resolve) => {
        const socket = getSocket();
        socket.emit("create_room", parsed.data, (res) => {
          if (res?.ok && res.room) {
            handleSwitchRoom(res.room.id);
            resolve(null);
          } else {
            resolve(res?.error || "Could not create room.");
          }
        });
      });
    },
    [handleSwitchRoom]
  );

  const handleEditRoom = useCallback(
    (
      roomId: string,
      updates: { name?: string; description?: string; isPrivate?: boolean }
    ): Promise<string | null> => {
      const parsed = editRoomSchema.safeParse({ roomId, ...updates });
      if (!parsed.success) {
        return Promise.resolve(formatZodError(parsed.error));
      }
      return new Promise((resolve) => {
        getSocket().emit("edit_room", parsed.data, (res) => {
          if (res?.ok) {
            resolve(null);
          } else {
            resolve(res?.error || "Could not update room.");
          }
        });
      });
    },
    []
  );

  const handleDeleteRoom = useCallback(
    (roomId: string): Promise<string | null> => {
      const parsed = deleteRoomSchema.safeParse({ roomId });
      if (!parsed.success) {
        return Promise.resolve(formatZodError(parsed.error));
      }
      return new Promise((resolve) => {
        getSocket().emit("delete_room", parsed.data, (res) => {
          if (res?.ok) {
            resolve(null);
          } else {
            resolve(res?.error || "Could not delete room.");
          }
        });
      });
    },
    []
  );

  return {
    handleSwitchRoom,
    handleCreateRoom,
    handleEditRoom,
    handleDeleteRoom,
  };
}
