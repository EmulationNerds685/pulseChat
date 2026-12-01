import { describe, expect, it, vi } from "vitest";
import type {
  ConfirmUploadAck,
  DeleteMessageAck,
  JoinRoomAck,
  RequestUploadAck,
  SendMessageAck,
} from "@/types/chat";
import { runAttachmentCleanup } from "../src/server/attachmentCleanup";
import {
  handleAttachmentDelivery,
  resolveThumbnailWidth,
  type AttachmentDeliveryRecord,
} from "../src/server/attachmentDelivery";
import { buildCspDirectives } from "../src/server/csp";
import { InMemoryChatStateStore } from "../src/server/state";
import {
  CloudinaryStorageProvider,
  resolveStorageProviderFromEnv,
  signCloudinaryApiParams,
  signCloudinaryDeliveryPath,
} from "../src/server/storage";
import {
  startTestChatServer,
  type TestClientSocket,
} from "./helpers/socketServer";

const CLOUDINARY_CONFIG = {
  cloudName: "demo-cloud",
  apiKey: "1234567890",
  apiSecret: "super-secret-cloudinary-key-never-leak",
};

function joinRoom(s: TestClientSocket, roomId: string): Promise<JoinRoomAck> {
  return new Promise((resolve) => s.emit("join_room", { roomId }, resolve));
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

describe("Step 8c.2: Provider selection & CSP derivation", () => {
  const r2Env = {
    R2_ACCOUNT_ID: "r2acc",
    R2_ACCESS_KEY_ID: "r2ak",
    R2_SECRET_ACCESS_KEY: "r2sk",
    R2_BUCKET: "r2bucket",
    R2_PUBLIC_BASE_URL: "https://media.example.com",
  };
  const cldEnv = {
    CLOUDINARY_CLOUD_NAME: "mycloud",
    CLOUDINARY_API_KEY: "mykey",
    CLOUDINARY_API_SECRET: "mysecret",
  };

  it("selects provider properly for none / r2 / cloudinary / both / explicit override", () => {
    expect(resolveStorageProviderFromEnv({}).selectedName).toBeNull();
    expect(resolveStorageProviderFromEnv(r2Env).selectedName).toBe("r2");
    expect(resolveStorageProviderFromEnv(cldEnv).selectedName).toBe(
      "cloudinary"
    );
    // Both configured -> Cloudinary wins
    expect(
      resolveStorageProviderFromEnv({ ...r2Env, ...cldEnv }).selectedName
    ).toBe("cloudinary");
    // Explicit override -> R2
    expect(
      resolveStorageProviderFromEnv({
        ...r2Env,
        ...cldEnv,
        STORAGE_PROVIDER: "r2",
      }).selectedName
    ).toBe("r2");
    // Missing secret -> disabled with warning
    const incomplete = resolveStorageProviderFromEnv({
      CLOUDINARY_CLOUD_NAME: "mycloud",
      CLOUDINARY_API_KEY: "mykey",
    });
    expect(incomplete.provider).toBeNull();
    expect(incomplete.warning).toMatch(/CLOUDINARY_API_SECRET/);
  });

  it("derives strict CSP for Cloudinary-only, R2-only, and none", () => {
    const cldCsp = buildCspDirectives({
      NODE_ENV: "production",
      ...cldEnv,
      ...r2Env, // Cloudinary wins -> R2 origins must NOT appear
    });
    expect(cldCsp.activeProvider).toBe("cloudinary");
    expect(cldCsp.connectSrc).toContain("https://api.cloudinary.com");
    expect(cldCsp.imgSrc).toContain("https://res.cloudinary.com");
    expect(cldCsp.imgSrc).not.toContain("https://api.cloudinary.com");
    expect(cldCsp.imgSrc).not.toContain("media.example.com");
    expect(cldCsp.connectSrc).not.toContain("r2.cloudflarestorage.com");

    const r2Csp = buildCspDirectives({
      NODE_ENV: "production",
      STORAGE_PROVIDER: "r2",
      ...r2Env,
    });
    expect(r2Csp.activeProvider).toBe("r2");
    expect(r2Csp.imgSrc).toContain("https://media.example.com");
    expect(r2Csp.connectSrc).toContain("https://r2acc.r2.cloudflarestorage.com");
    expect(r2Csp.imgSrc).not.toContain("cloudinary.com");

    const noneCsp = buildCspDirectives({ NODE_ENV: "production" });
    expect(noneCsp.activeProvider).toBeNull();
    expect(noneCsp.imgSrc).not.toContain("cloudinary.com");
    expect(noneCsp.connectSrc).not.toContain("cloudinary.com");
  });
});

describe("Step 8c.2: Cloudinary signing, upload, verify (including 429 retry), delete & cleanup", () => {
  it("generates valid Cloudinary signatures and never leaks API secret in payloads", async () => {
    const sig = signCloudinaryApiParams(
      {
        timestamp: 1700000000,
        public_id: "pulsechat/general/u1/abc",
        type: "authenticated",
      },
      CLOUDINARY_CONFIG.apiSecret
    );
    expect(sig).toMatch(/^[a-f0-9]{40}$/);

    const deliverySig = signCloudinaryDeliveryPath(
      "f_auto,q_auto/pulsechat/general/u1/abc.png",
      CLOUDINARY_CONFIG.apiSecret
    );
    expect(deliverySig).toMatch(/^s--[A-Za-z0-9_-]{8}--$/);

    const provider = new CloudinaryStorageProvider(CLOUDINARY_CONFIG, vi.fn());
    const created = await provider.createUpload({
      roomId: "general",
      userId: "u1",
      fileName: "../../secret.png",
      mime: "image/png",
      size: 1024,
    });
    expect(created.key).toMatch(/^pulsechat\/general\/u1\/.+$/);
    expect(created.key).not.toContain("secret");
    expect(created.upload.kind).toBe("cloudinary-post");
    if (created.upload.kind === "cloudinary-post") {
      expect(created.upload.fields.type).toBe("authenticated");
      expect(created.upload.fields.public_id).toBe(created.key);
      expect(JSON.stringify(created)).not.toContain(
        CLOUDINARY_CONFIG.apiSecret
      );
    }
  });

  it("handles confirm_upload 429 retryably without deleting asset, then succeeds on retry; cleans up on delete & stale pending", async () => {
    const store = new InMemoryChatStateStore();
    const fetchMock = vi.fn<typeof fetch>();
    const provider = new CloudinaryStorageProvider(
      CLOUDINARY_CONFIG,
      fetchMock
    );
    const harness = await startTestChatServer({
      store,
      storageProvider: provider,
    });

    try {
      const alice = await harness.connectClient({
        id: "u-alice",
        username: "Alice",
      });
      await joinRoom(alice, "general");

      const req = await requestUpload(alice, {
        roomId: "general",
        fileName: "cat.png",
        mime: "image/png",
        size: 1024,
      });
      expect(req.ok && req.attachmentId && req.upload?.kind === "cloudinary-post").toBe(
        true
      );
      // Secret never in request_upload ack
      expect(JSON.stringify(req)).not.toContain(CLOUDINARY_CONFIG.apiSecret);

      const attRecord = await store.getAttachmentById(req.attachmentId!);
      const publicId = attRecord!.key;

      // 1) Admin API returns 429 -> retryable=true, asset NOT deleted, stays PENDING
      fetchMock.mockResolvedValueOnce(new Response("rate limited", { status: 429 }));
      const retryableRes = await confirmUpload(alice, req.attachmentId!);
      expect(retryableRes.ok).toBe(false);
      expect(retryableRes.retryable).toBe(true);
      expect((await store.getAttachmentById(req.attachmentId!))?.status).toBe(
        "PENDING"
      );
      // Only 1 fetch call (GET Admin API), zero destroy calls
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 2) Retry confirm_upload -> Admin API returns valid asset -> READY + same-origin URL
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            public_id: publicId,
            type: "authenticated",
            format: "png",
            bytes: 1024,
            width: 640,
            height: 480,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
      const okRes = await confirmUpload(alice, req.attachmentId!);
      expect(okRes.ok).toBe(true);
      expect(okRes.attachment?.url).toBe(`/api/attachments/${req.attachmentId}`);
      expect(JSON.stringify(okRes)).not.toContain("cloudinary.com");
      expect(JSON.stringify(okRes)).not.toContain(CLOUDINARY_CONFIG.apiSecret);

      // Send message -> payload uses same-origin URL, never raw Cloudinary URL
      const sent = await sendMsg(alice, {
        content: "Here is my cat",
        attachmentIds: [req.attachmentId!],
      });
      expect(sent.ok).toBe(true);
      expect(sent.message?.attachments?.[0].url).toBe(
        `/api/attachments/${req.attachmentId}`
      );
      expect(JSON.stringify(sent)).not.toContain("cloudinary.com");

      // Delete message -> calls Cloudinary destroy with invalidate=true
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ result: "ok" }), { status: 200 })
      );
      const delRes = await deleteMsg(alice, sent.message!.id);
      expect(delRes.ok).toBe(true);
      await vi.waitFor(() => {
        const destroyCall = fetchMock.mock.calls.find((c) =>
          String(c[0]).includes("/image/destroy")
        );
        expect(destroyCall).toBeTruthy();
        expect(String(destroyCall?.[1]?.body)).toContain("invalidate=true");
        expect(String(destroyCall?.[1]?.body)).toContain("type=authenticated");
      });

      // Stale PENDING cleanup (>1h) calls Cloudinary destroy
      const stale = await store.createPendingAttachment({
        uploaderId: "u-alice",
        roomId: "general",
        key: "pulsechat/general/u-alice/stale-id",
        fileName: "stale.png",
        mime: "image/png",
        size: 100,
      });
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ result: "ok" }), { status: 200 })
      );
      const cleanup = await runAttachmentCleanup({
        store,
        storage: provider,
        pendingMaxAgeMs: 0,
        now: Date.now() + 1000,
      });
      expect(cleanup.expiredPendingCleaned).toBe(1);
      expect(await store.getAttachmentById(stale.id)).toBeNull();
    } finally {
      await harness.close();
    }
  });

  it("rejects confirm_upload on missing asset, wrong format, oversized bytes, or dimensions > 8000", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const provider = new CloudinaryStorageProvider(
      CLOUDINARY_CONFIG,
      fetchMock
    );

    // 404 missing
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    expect(
      (
        await provider.verifyUpload({
          key: "pulsechat/general/u1/x",
          expectedMime: "image/png",
          expectedSize: 100,
        })
      ).ok
    ).toBe(false);

    // Disallowed format (svg)
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          public_id: "pulsechat/general/u1/x",
          type: "authenticated",
          format: "svg",
          bytes: 100,
          width: 100,
          height: 100,
        }),
        { status: 200 }
      )
    );
    expect(
      (
        await provider.verifyUpload({
          key: "pulsechat/general/u1/x",
          expectedMime: "image/png",
          expectedSize: 100,
        })
      ).ok
    ).toBe(false);

    // Oversized bytes (>5 MB)
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          public_id: "pulsechat/general/u1/x",
          type: "authenticated",
          format: "png",
          bytes: 6 * 1024 * 1024,
          width: 100,
          height: 100,
        }),
        { status: 200 }
      )
    );
    expect(
      (
        await provider.verifyUpload({
          key: "pulsechat/general/u1/x",
          expectedMime: "image/png",
          expectedSize: 100,
        })
      ).ok
    ).toBe(false);

    // Oversized dimensions (>8000)
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          public_id: "pulsechat/general/u1/x",
          type: "authenticated",
          format: "png",
          bytes: 1024,
          width: 8001,
          height: 100,
        }),
        { status: 200 }
      )
    );
    expect(
      (
        await provider.verifyUpload({
          key: "pulsechat/general/u1/x",
          expectedMime: "image/png",
          expectedSize: 1024,
        })
      ).ok
    ).toBe(false);
  });
});

describe("Step 8c.2: /api/attachments/[id] split delivery, authz, streaming, ETag & abort", () => {
  const provider = new CloudinaryStorageProvider(CLOUDINARY_CONFIG, vi.fn());

  function makeAttachment(
    overrides: Partial<AttachmentDeliveryRecord> = {}
  ): AttachmentDeliveryRecord {
    return {
      id: "att-1",
      key: "pulsechat/room-1/u-1/uuid-1",
      fileName: 'my "unsafe" photo\n.png',
      mime: "image/png",
      size: 2048,
      status: "READY",
      messageId: "msg-1",
      messageDeletedAt: null,
      room: { slug: "room-1", isPrivate: false },
      ...overrides,
    };
  }

  it("enforces thumbnail width whitelist (320, 640, 1280) with fallback to 640", () => {
    expect(resolveThumbnailWidth(null)).toBeNull();
    expect(resolveThumbnailWidth("320")).toBe(320);
    expect(resolveThumbnailWidth("640")).toBe(640);
    expect(resolveThumbnailWidth("1280")).toBe(1280);
    expect(resolveThumbnailWidth("500")).toBe(640);
    expect(resolveThumbnailWidth("99999")).toBe(640);
    expect(resolveThumbnailWidth("abc")).toBe(640);
  });

  it("returns 404 for signed-out, non-member, deleted message, or deleted attachment", async () => {
    const baseDeps = {
      getSessionUserId: async () => "u-member",
      loadAttachment: async () => makeAttachment(),
      canAccessRoom: async () => true,
      consumeRateLimit: async () => ({ allowed: true }),
      getStorageProvider: () => provider,
    };

    // Signed out -> 404
    const r1 = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1"),
      "att-1",
      { ...baseDeps, getSessionUserId: async () => null }
    );
    expect(r1.status).toBe(404);

    // Non-member -> 404 (never 403)
    const r2 = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1"),
      "att-1",
      { ...baseDeps, canAccessRoom: async () => false }
    );
    expect(r2.status).toBe(404);

    // Deleted message -> 404
    const r3 = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1"),
      "att-1",
      {
        ...baseDeps,
        loadAttachment: async () =>
          makeAttachment({ messageDeletedAt: new Date() }),
      }
    );
    expect(r3.status).toBe(404);

    // DELETED attachment -> 404
    const r4 = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1"),
      "att-1",
      {
        ...baseDeps,
        loadAttachment: async () => makeAttachment({ status: "DELETED" }),
      }
    );
    expect(r4.status).toBe(404);

    // Wrong DB MIME (svg) -> 404
    const r5 = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1"),
      "att-1",
      {
        ...baseDeps,
        loadAttachment: async () => makeAttachment({ mime: "image/svg+xml" }),
      }
    );
    expect(r5.status).toBe(404);
  });

  it("redirects public rooms (302), streams private rooms (200) without exposing Cloudinary URL, and flips on privacy toggle", async () => {
    let isPrivate = false;
    const upstreamFetch = vi.fn<typeof fetch>().mockImplementation(async () => {
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: {
          "Content-Type": "text/html", // Malicious/wrong upstream header must be ignored
          "Content-Length": "4",
        },
      });
    });

    const deps = {
      getSessionUserId: async () => "u-member",
      loadAttachment: async () =>
        makeAttachment({ room: { slug: "room-1", isPrivate } }),
      canAccessRoom: async () => true,
      consumeRateLimit: async () => ({ allowed: true }),
      getStorageProvider: () => provider,
      fetchImpl: upstreamFetch,
    };

    // 1) Public room -> 302 redirect to signed res.cloudinary.com URL with whitelisted width
    const pubRes = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1?w=999"),
      "att-1",
      deps
    );
    expect(pubRes.status).toBe(302);
    const loc = pubRes.headers.get("Location") ?? "";
    expect(loc).toContain("https://res.cloudinary.com/demo-cloud/image/authenticated/s--");
    expect(loc).toContain("w_640"); // 999 fell back to 640
    expect(pubRes.headers.get("Cache-Control")).toBe("private, max-age=300");
    expect(upstreamFetch).not.toHaveBeenCalled();

    // 2) Flip room to PRIVATE -> streams bytes, no Location, no Cloudinary URL, DB Content-Type, nosniff
    isPrivate = true;
    const privRes = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1?w=320"),
      "att-1",
      deps
    );
    expect(privRes.status).toBe(200);
    expect(privRes.headers.get("Location")).toBeNull();
    expect(privRes.headers.get("Content-Type")).toBe("image/png"); // From DB, NOT text/html!
    expect(privRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(privRes.headers.get("Cache-Control")).toBe("private, max-age=300");
    expect(privRes.headers.get("Content-Disposition")).toBe("inline");
    const etag = privRes.headers.get("ETag");
    expect(etag).toBeTruthy();
    for (const [, val] of privRes.headers.entries()) {
      expect(val).not.toContain("cloudinary.com");
    }
    const bodyBytes = new Uint8Array(await privRes.arrayBuffer());
    expect(Array.from(bodyBytes)).toEqual([1, 2, 3, 4]);
    expect(upstreamFetch).toHaveBeenCalledTimes(1);

    // 3) Matching If-None-Match ETag returns 304 without re-streaming
    const cachedRes = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1?w=320", {
        headers: { "If-None-Match": etag! },
      }),
      "att-1",
      deps
    );
    expect(cachedRes.status).toBe(304);
    expect(upstreamFetch).toHaveBeenCalledTimes(1); // No extra upstream call!

    // 4) Download mode sets ASCII-safe Content-Disposition attachment
    const dlRes = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1?download=1"),
      "att-1",
      deps
    );
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="[A-Za-z0-9._-]+"$/
    );
  });

  it("aborts upstream fetch on client disconnect and returns 502 with no upstream details on oversize or failure", async () => {
    const clientAbort = new AbortController();
    let upstreamSignal: AbortSignal | undefined;
    let markFetchStarted!: () => void;
    const fetchStarted = new Promise<void>((resolve) => {
      markFetchStarted = resolve;
    });

    const hangingFetch = vi
      .fn<typeof fetch>()
      .mockImplementation(async (_input, init) => {
        upstreamSignal = init?.signal ?? undefined;
        markFetchStarted();
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        });
      });

    const baseDeps = {
      getSessionUserId: async () => "u-member",
      loadAttachment: async () =>
        makeAttachment({ room: { slug: "room-1", isPrivate: true } }),
      canAccessRoom: async () => true,
      consumeRateLimit: async () => ({ allowed: true }),
      getStorageProvider: () => provider,
    };

    const reqPromise = handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1", {
        signal: clientAbort.signal,
      }),
      "att-1",
      { ...baseDeps, fetchImpl: hangingFetch }
    );
    await fetchStarted;
    clientAbort.abort();
    const abortedRes = await reqPromise;
    expect(upstreamSignal?.aborted).toBe(true);
    expect(abortedRes.status).toBe(502);

    // Oversized upstream Content-Length rejected with 502 and no upstream leak
    const oversizedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(new Uint8Array(16), {
        status: 200,
        headers: { "Content-Length": String(10 * 1024 * 1024) },
      })
    );
    const overRes = await handleAttachmentDelivery(
      new Request("https://app.example.com/api/attachments/att-1"),
      "att-1",
      { ...baseDeps, fetchImpl: oversizedFetch }
    );
    expect(overRes.status).toBe(502);
    const overText = await overRes.text();
    expect(overText).not.toContain("cloudinary");
    expect(overText).not.toContain("10485760");
  });
});
