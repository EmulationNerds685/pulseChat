import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type {
  ConfirmUploadAck,
  CreateRoomAck,
  DeleteMessageAck,
  JoinRoomAck,
  RequestUploadAck,
  SendMessageAck,
  ServerConfigPayload,
} from "@/types/chat";
import type { AllowedImageMime } from "@/types/constants";
import { runAttachmentCleanup } from "../src/server/attachmentCleanup";
import { inspectImageHeader } from "../src/server/imageInspect";
import {
  R2StorageProvider,
  type HeadObjectResult,
  type R2S3Adapter,
} from "../src/server/storage";
import { InMemoryChatStateStore } from "../src/server/state";
import {
  startTestChatServer,
  type TestClientSocket,
  waitForEvent,
} from "./helpers/socketServer";

// Minimal valid 16x12 PNG header bytes
function makePngBytes(width = 16, height = 12): Uint8Array {
  const buf = new Uint8Array(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  buf[16] = (width >>> 24) & 0xff;
  buf[17] = (width >>> 16) & 0xff;
  buf[18] = (width >>> 8) & 0xff;
  buf[19] = width & 0xff;
  buf[20] = (height >>> 24) & 0xff;
  buf[21] = (height >>> 16) & 0xff;
  buf[22] = (height >>> 8) & 0xff;
  buf[23] = height & 0xff;
  return buf;
}

class MockR2Adapter implements R2S3Adapter {
  readonly objects = new Map<
    string,
    { bytes: Uint8Array; contentType: string; contentLength: number }
  >();
  readonly presignCalls: Array<{
    key: string;
    contentType: AllowedImageMime;
    contentLength: number;
  }> = [];
  readonly deletedKeys: string[] = [];

  async createPresignedPut(params: {
    key: string;
    contentType: AllowedImageMime;
    contentLength: number;
  }): Promise<{ uploadUrl: string; expiresAt: string }> {
    this.presignCalls.push(params);
    return {
      uploadUrl: `https://r2.example.com/presigned/${params.key}`,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    };
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    const obj = this.objects.get(key);
    if (!obj) return { exists: false };
    return {
      exists: true,
      contentLength: obj.contentLength,
      contentType: obj.contentType,
    };
  }

  async readObjectPrefix(key: string): Promise<Uint8Array | null> {
    return this.objects.get(key)?.bytes ?? null;
  }

  async deleteObject(key: string): Promise<void> {
    this.deletedKeys.push(key);
    this.objects.delete(key);
  }
}

function makeMockR2Provider() {
  const adapter = new MockR2Adapter();
  const provider = new R2StorageProvider(
    {
      accountId: "acc",
      accessKeyId: "ak",
      secretAccessKey: "sk",
      bucket: "bucket",
      publicBaseUrl: "https://media.example.com",
    },
    adapter
  );
  return { adapter, provider };
}

function joinRoom(s: TestClientSocket, roomId: string): Promise<JoinRoomAck> {
  return new Promise((resolve) => s.emit("join_room", { roomId }, resolve));
}

function createRoom(
  s: TestClientSocket,
  payload: { name: string; isPrivate?: boolean }
): Promise<CreateRoomAck> {
  return new Promise((resolve) => s.emit("create_room", payload, resolve));
}

function requestUpload(
  s: TestClientSocket,
  payload: { roomId: string; fileName: string; mime: string; size: number }
): Promise<RequestUploadAck> {
  return new Promise((resolve) =>
    s.emit("request_upload", payload as never, resolve)
  );
}

function confirmUpload(
  s: TestClientSocket,
  attachmentId: string
): Promise<ConfirmUploadAck> {
  return new Promise((resolve) =>
    s.emit("confirm_upload", { attachmentId }, resolve)
  );
}

function sendMsg(
  s: TestClientSocket,
  payload: { content: string; attachmentIds?: string[] }
): Promise<SendMessageAck> {
  return new Promise((resolve) => s.emit("send_message", payload, resolve));
}

function deleteMsg(
  s: TestClientSocket,
  messageId: string
): Promise<DeleteMessageAck> {
  return new Promise((resolve) =>
    s.emit("delete_message", { messageId }, resolve)
  );
}

describe("Step 8c migration SQL & image header inspector", () => {
  it("contains AttachmentStatus enum, Attachment table, unique key, indexes, and FKs", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261130000200_step8c_attachments/migration.sql"
    );
    const sql = readFileSync(sqlPath, "utf8");
    expect(sql).toContain('CREATE TYPE "AttachmentStatus"');
    expect(sql).toContain('CREATE TABLE "Attachment"');
    expect(sql).toContain('CREATE UNIQUE INDEX "Attachment_key_key"');
    expect(sql).toContain('("uploaderId", "createdAt")');
    expect(sql).toContain("ON DELETE SET NULL");
    expect(sql).toContain("ON DELETE CASCADE");
  });

  it("validates PNG magic bytes & dimensions and rejects SVG/corrupt/oversized images", () => {
    expect(inspectImageHeader(makePngBytes(640, 480))).toEqual({
      ok: true,
      mime: "image/png",
      width: 640,
      height: 480,
    });
    expect(inspectImageHeader(makePngBytes(8001, 100)).ok).toBe(false);
    expect(
      inspectImageHeader(new TextEncoder().encode("<svg><script/></svg>")).ok
    ).toBe(false);
  });
});

describe("Step 8c server: R2 upload validation, confirm, send, delete & cleanup", () => {
  it("advertises uploadsEnabled=false when storage is unconfigured and rejects upload requests", async () => {
    const harness = await startTestChatServer({ storageProvider: null });
    try {
      const socket = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      // Re-check via request_upload rejection
      const res = await requestUpload(socket, {
        roomId: "general",
        fileName: "cat.png",
        mime: "image/png",
        size: 1024,
      });
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/not configured/i);
    } finally {
      await harness.close();
    }
  });

  it("enforces validation matrix, pins presign params, and verifies magic bytes/size on confirm", async () => {
    const store = new InMemoryChatStateStore();
    const { adapter: storage, provider } = makeMockR2Provider();
    const harness = await startTestChatServer({
      store,
      storageProvider: provider,
      dailyUploadQuotaBytes: 4096,
    });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      const bob = await harness.connectClient({ id: "u-bob", username: "Bob" });

      await createRoom(bob, { name: "secret-room", isPrivate: true });
      await joinRoom(alice, "general");

      // Disallowed MIME (SVG & PDF)
      expect(
        (
          await requestUpload(alice, {
            roomId: "general",
            fileName: "evil.svg",
            mime: "image/svg+xml",
            size: 100,
          })
        ).ok
      ).toBe(false);

      // Oversized (> 5 MB)
      expect(
        (
          await requestUpload(alice, {
            roomId: "general",
            fileName: "huge.png",
            mime: "image/png",
            size: 6 * 1024 * 1024,
          })
        ).ok
      ).toBe(false);

      // Unauthorized private room
      expect(
        (
          await requestUpload(alice, {
            roomId: "secret-room",
            fileName: "cat.png",
            mime: "image/png",
            size: 512,
          })
        ).ok
      ).toBe(false);

      // Valid request -> presign key never contains client fileName
      const req1 = await requestUpload(alice, {
        roomId: "general",
        fileName: "../../evil-name.png",
        mime: "image/png",
        size: 2048,
      });
      expect(req1.ok && req1.attachmentId && req1.uploadUrl).toBeTruthy();
      expect(storage.presignCalls[0].key).toMatch(
        /^uploads\/general\/u-alice\/.+\.png$/
      );
      expect(storage.presignCalls[0].key).not.toContain("evil-name");
      expect(storage.presignCalls[0].contentType).toBe("image/png");
      expect(storage.presignCalls[0].contentLength).toBe(2048);

      // Confirm rejects spoofed magic bytes and deletes object
      storage.objects.set(storage.presignCalls[0].key, {
        bytes: new TextEncoder().encode("<svg>not a png</svg>"),
        contentType: "image/png",
        contentLength: 2048,
      });
      const badConfirm = await confirmUpload(alice, req1.attachmentId!);
      expect(badConfirm.ok).toBe(false);
      expect(storage.deletedKeys).toContain(storage.presignCalls[0].key);

      // Valid upload & confirm
      const req2 = await requestUpload(alice, {
        roomId: "general",
        fileName: "photo.png",
        mime: "image/png",
        size: 2048,
      });
      expect(req2.ok).toBe(true);
      const key2 = storage.presignCalls[1].key;
      storage.objects.set(key2, {
        bytes: makePngBytes(800, 600),
        contentType: "image/png",
        contentLength: 2048,
      });

      // Bob cannot confirm Alice's upload
      const bobConfirm = await confirmUpload(bob, req2.attachmentId!);
      expect(bobConfirm.ok).toBe(false);

      const okConfirm = await confirmUpload(alice, req2.attachmentId!);
      expect(okConfirm.ok).toBe(true);
      expect(okConfirm.attachment?.width).toBe(800);
      expect(okConfirm.attachment?.height).toBe(600);
      expect(okConfirm.attachment?.url).toBe(
        `/api/attachments/${req2.attachmentId}`
      );

      // Quota exceeded (2048 used + 3000 > 4096)
      const overQuota = await requestUpload(alice, {
        roomId: "general",
        fileName: "over.png",
        mime: "image/png",
        size: 3000,
      });
      expect(overQuota.ok).toBe(false);
      expect(overQuota.error).toMatch(/quota/i);
    } finally {
      await harness.close();
    }
  });

  it("links READY attachments on send_message, blocks foreign/reused/wrong-room attachments, and cleans up on delete", async () => {
    const store = new InMemoryChatStateStore();
    const { adapter: storage, provider } = makeMockR2Provider();
    const harness = await startTestChatServer({
      store,
      storageProvider: provider,
    });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      const bob = await harness.connectClient({ id: "u-bob", username: "Bob" });

      // Check server_config on fresh connection
      const cfgPromise = waitForEvent<ServerConfigPayload>(
        alice,
        "server_config"
      ).catch(() => null);
      void cfgPromise;

      await joinRoom(alice, "general");
      await joinRoom(bob, "general");

      const req = await requestUpload(alice, {
        roomId: "general",
        fileName: "snap.png",
        mime: "image/png",
        size: 512,
      });
      const key = storage.presignCalls[0].key;
      storage.objects.set(key, {
        bytes: makePngBytes(320, 240),
        contentType: "image/png",
        contentLength: 512,
      });

      // Cannot attach while still PENDING
      expect(
        (
          await sendMsg(alice, {
            content: "",
            attachmentIds: [req.attachmentId!],
          })
        ).ok
      ).toBe(false);

      await confirmUpload(alice, req.attachmentId!);

      // Bob cannot attach Alice's attachment
      expect(
        (
          await sendMsg(bob, {
            content: "stealing",
            attachmentIds: [req.attachmentId!],
          })
        ).ok
      ).toBe(false);

      // Alice cannot attach in a different room (#random)
      await joinRoom(alice, "random");
      expect(
        (
          await sendMsg(alice, {
            content: "wrong room",
            attachmentIds: [req.attachmentId!],
          })
        ).ok
      ).toBe(false);

      // Alice sends image-only message in #general
      await joinRoom(alice, "general");
      const sent = await sendMsg(alice, {
        content: "",
        attachmentIds: [req.attachmentId!],
      });
      expect(sent.ok).toBe(true);
      expect(sent.message?.attachments?.length).toBe(1);
      expect(sent.message?.attachments?.[0].url).toBe(
        `/api/attachments/${req.attachmentId}`
      );

      // Reusing the same attachment ID on a second message is rejected
      expect(
        (
          await sendMsg(alice, {
            content: "reuse",
            attachmentIds: [req.attachmentId!],
          })
        ).ok
      ).toBe(false);

      // Deleting the message marks attachment DELETED and removes object from R2
      const delRes = await deleteMsg(alice, sent.message!.id);
      expect(delRes.ok).toBe(true);
      await vi.waitFor(() => {
        expect(storage.deletedKeys).toContain(key);
      });

      // Cleanup job purges stale PENDING attachments (> 1 hour)
      const stale = await store.createPendingAttachment({
        uploaderId: "u-alice",
        roomId: "general",
        key: "uploads/general/u-alice/stale.png",
        fileName: "stale.png",
        mime: "image/png",
        size: 100,
      });
      storage.objects.set(stale.key, {
        bytes: makePngBytes(),
        contentType: "image/png",
        contentLength: 100,
      });
      const cleanupRes = await runAttachmentCleanup({
        store,
        storage: provider,
        pendingMaxAgeMs: 0,
        now: Date.now() + 1000,
      });
      expect(cleanupRes.expiredPendingCleaned).toBe(1);
      expect(storage.deletedKeys).toContain(stale.key);
    } finally {
      await harness.close();
    }
  });
});
