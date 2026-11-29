import type { JoinRoomAck, JoinRoomPayload } from "@/types/chat";

export interface SocketLike {
  emit: (
    event: "join_room",
    payload: JoinRoomPayload,
    ack?: (res: JoinRoomAck) => void
  ) => unknown;
}

export function rejoinOnReconnect({
  socket,
  roomId,
  onFallbackToGeneral,
  onError,
}: {
  socket: SocketLike;
  roomId: string;
  onFallbackToGeneral: (failedRoomId: string, notice: string) => void;
  onError: (message: string) => void;
}) {
  socket.emit("join_room", { roomId }, (res?: JoinRoomAck) => {
    if (res?.ok) return;

    if (roomId !== "general") {
      const notice = `Room #${roomId} is no longer available. Switched to #general.`;
      onFallbackToGeneral(roomId, notice);
      socket.emit("join_room", { roomId: "general" }, (fallbackRes?: JoinRoomAck) => {
        if (!fallbackRes?.ok) {
          onError(
            fallbackRes?.error || "Could not rejoin #general after reconnect."
          );
        }
      });
    } else {
      onError(res?.error || "Could not rejoin room after reconnect.");
    }
  });
}

export function switchRoomWithAck({
  socket,
  previousRoomId,
  targetRoomId,
  onOptimisticSwitch,
  onRevert,
  onError,
}: {
  socket: SocketLike;
  previousRoomId: string;
  targetRoomId: string;
  onOptimisticSwitch: (roomId: string) => void;
  onRevert: (roomId: string) => void;
  onError: (message: string) => void;
}) {
  onOptimisticSwitch(targetRoomId);

  socket.emit("join_room", { roomId: targetRoomId }, (res?: JoinRoomAck) => {
    if (!res?.ok) {
      onRevert(previousRoomId);
      onError(res?.error || `Could not switch to #${targetRoomId}.`);
    }
  });
}
