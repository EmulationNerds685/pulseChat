import { afterEach, describe, expect, it } from "vitest";
import { extractSessionToken } from "../src/server/auth";
import {
  startTestChatServer,
  waitForEvent,
  type TestChatServer,
} from "./helpers/socketServer";

let server: TestChatServer | null = null;

afterEach(async () => {
  if (server) {
    await server.close();
    server = null;
  }
});

describe("Authentication & authorization", () => {
  it("extracts Auth.js session token from both HTTP and __Secure- HTTPS cookies", () => {
    expect(
      extractSessionToken("foo=bar; authjs.session-token=tok_dev_123; baz=1")
    ).toBe("tok_dev_123");
    expect(
      extractSessionToken(
        "__Secure-authjs.session-token=tok_prod_456; authjs.session-token=tok_dev_123"
      )
    ).toBe("tok_prod_456");
    expect(extractSessionToken(undefined)).toBeUndefined();
  });

  it("rejects unauthenticated Socket.IO handshakes with Unauthorized", async () => {
    server = await startTestChatServer();
    const unauth = server.connectRaw();

    const err = await new Promise<Error>((resolve) => {
      unauth.once("connect_error", (e) => resolve(e));
    });
    expect(err.message).toBe("Unauthorized");
  });

  it("enforces private room membership and owner-only edit/delete, and persists lastRoomId", async () => {
    server = await startTestChatServer();
    const owner = await server.connectClient({
      id: "owner-1",
      username: "Owner",
      avatarColor: "#6366f1",
    });
    const outsider = await server.connectClient({
      id: "outsider-2",
      username: "Outsider",
      avatarColor: "#10b981",
    });

    // Owner creates a private room
    const created = await new Promise<{
      ok: boolean;
      room?: { id: string; isPrivate: boolean; ownerId: string | null };
    }>((r) =>
      owner.emit(
        "create_room",
        { name: "secret-lab", description: "Private", isPrivate: true },
        r
      )
    );
    expect(created.ok).toBe(true);
    expect(created.room?.isPrivate).toBe(true);
    expect(created.room?.ownerId).toBe("owner-1");

    // Owner can join and send messages, and lastRoomId is persisted
    const ownerJoin = await new Promise<{ ok: boolean }>((r) =>
      owner.emit("join_room", { roomId: "secret-lab" }, r)
    );
    expect(ownerJoin.ok).toBe(true);
    expect(await server.store.getUserLastRoom("owner-1")).toBe("secret-lab");

    const ownerMsg = await new Promise<{
      ok: boolean;
      message?: { id: string; sender: string };
    }>((r) => owner.emit("send_message", { content: "classified" }, r));
    expect(ownerMsg.ok).toBe(true);
    expect(ownerMsg.message?.sender).toBe("Owner");

    // Outsider cannot join or load history for private room
    const outsiderJoin = await new Promise<{ ok: boolean; error?: string }>(
      (r) => outsider.emit("join_room", { roomId: "secret-lab" }, r)
    );
    expect(outsiderJoin.ok).toBe(false);
    expect(outsiderJoin.error).toMatch(/forbidden/i);

    await new Promise<void>((r) =>
      outsider.emit("join_room", { roomId: "general" }, () => r())
    );
    const outsiderHistory = await new Promise<{ ok: boolean; error?: string }>(
      (r) =>
        outsider.emit(
          "load_more_history",
          { roomId: "secret-lab", cursor: ownerMsg.message!.id },
          r
        )
    );
    expect(outsiderHistory.ok).toBe(false);
    expect(outsiderHistory.error).toMatch(/forbidden/i);

    // Outsider cannot edit or delete owner's room
    const outsiderEdit = await new Promise<{ ok: boolean; error?: string }>(
      (r) =>
        outsider.emit(
          "edit_room",
          { roomId: "secret-lab", description: "Hacked" },
          r
        )
    );
    expect(outsiderEdit.ok).toBe(false);
    expect(outsiderEdit.error).toMatch(/forbidden/i);

    const outsiderDelete = await new Promise<{ ok: boolean; error?: string }>(
      (r) => outsider.emit("delete_room", { roomId: "secret-lab" }, r)
    );
    expect(outsiderDelete.ok).toBe(false);
    expect(outsiderDelete.error).toMatch(/forbidden/i);

    // Owner CAN edit and delete their room
    const ownerEdit = await new Promise<{
      ok: boolean;
      room?: { description: string };
    }>((r) =>
      owner.emit(
        "edit_room",
        { roomId: "secret-lab", description: "Updated secret" },
        r
      )
    );
    expect(ownerEdit.ok).toBe(true);
    expect(ownerEdit.room?.description).toBe("Updated secret");

    const deletedEvent = waitForEvent<{ roomId: string }>(
      owner,
      "room_deleted"
    );
    const ownerDelete = await new Promise<{ ok: boolean }>((r) =>
      owner.emit("delete_room", { roomId: "secret-lab" }, r)
    );
    expect(ownerDelete.ok).toBe(true);
    expect((await deletedEvent).roomId).toBe("secret-lab");
    expect(await server.store.hasRoom("secret-lab")).toBe(false);
  });
});
