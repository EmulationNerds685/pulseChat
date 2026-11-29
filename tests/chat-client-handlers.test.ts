import { describe, expect, it, vi } from "vitest";
import {
  rejoinOnReconnect,
  switchRoomWithAck,
  type SocketLike,
} from "@/lib/chatActions";
import type { JoinRoomAck } from "@/types/chat";

describe("Client socket action helpers (bugs 2 & 3)", () => {
  it("Bug 2: falls back to general and emits a banner notice when reconnect rejoin fails for a missing room", () => {
    const emitted: Array<{ event: string; payload: unknown }> = [];
    const socket: SocketLike = {
      emit: (event, payload, ack) => {
        emitted.push({ event, payload });
        const roomId = payload.roomId;
        if (roomId === "deleted-room") {
          ack?.({ ok: false, error: "Room does not exist." });
        } else {
          ack?.({ ok: true, roomId });
        }
      },
    };

    const onFallbackToGeneral = vi.fn();
    const onError = vi.fn();

    rejoinOnReconnect({
      socket,
      roomId: "deleted-room",
      onFallbackToGeneral,
      onError,
    });

    expect(onFallbackToGeneral).toHaveBeenCalledTimes(1);
    expect(onFallbackToGeneral).toHaveBeenCalledWith(
      "deleted-room",
      expect.stringContaining("#general")
    );
    expect(onError).not.toHaveBeenCalled();
    expect(emitted).toHaveLength(2);
    expect(emitted[1].payload).toMatchObject({ roomId: "general" });
  });

  it("Bug 3: reverts to previous room and reports error when room switch ack fails", () => {
    const socket: SocketLike = {
      emit: (_event, _payload, ack) => {
        ack?.({ ok: false, error: "Room does not exist." } as JoinRoomAck);
      },
    };

    const onOptimisticSwitch = vi.fn();
    const onRevert = vi.fn();
    const onError = vi.fn();

    switchRoomWithAck({
      socket,
      previousRoomId: "tech",
      targetRoomId: "missing-room",
      onOptimisticSwitch,
      onRevert,
      onError,
    });

    expect(onOptimisticSwitch).toHaveBeenCalledWith("missing-room");
    expect(onRevert).toHaveBeenCalledWith("tech");
    expect(onError).toHaveBeenCalledWith("Room does not exist.");
  });
});
