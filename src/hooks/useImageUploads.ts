"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { MessageAttachment, UploadInstruction } from "@/types/chat";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_ATTACHMENT_SIZE_BYTES,
  type AllowedImageMime,
} from "@/types/constants";

export type DraftUploadStatus =
  | "uploading"
  | "verifying"
  | "verify-retry"
  | "ready"
  | "error";

export interface DraftAttachment {
  localId: string;
  attachmentId?: string;
  fileName: string;
  previewUrl: string;
  progress: number;
  status: DraftUploadStatus;
  error?: string;
  attachment?: MessageAttachment;
}

function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return (ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime);
}

function uploadToR2Put(
  url: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(file);
  });
}

function uploadToCloudinaryPost(
  instruction: Extract<UploadInstruction, { kind: "cloudinary-post" }>,
  file: File,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", instruction.uploadUrl, true);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));

    const form = new FormData();
    for (const [key, value] of Object.entries(instruction.fields)) {
      form.append(key, value);
    }
    form.append("file", file);
    xhr.send(form);
  });
}

export function useImageUploads({
  roomId,
  enabled,
  connected,
}: {
  roomId: string;
  enabled: boolean;
  connected: boolean;
}) {
  const [drafts, setDrafts] = useState<DraftAttachment[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const draftsRef = useRef<DraftAttachment[]>([]);
  draftsRef.current = drafts;

  const revokeUrl = (url: string) => {
    if (
      url &&
      typeof URL !== "undefined" &&
      typeof URL.revokeObjectURL === "function"
    ) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }
  };

  useEffect(() => {
    for (const d of draftsRef.current) {
      revokeUrl(d.previewUrl);
    }
    setDrafts([]);
    setAnnouncement("");
  }, [roomId]);

  useEffect(() => {
    return () => {
      for (const d of draftsRef.current) {
        revokeUrl(d.previewUrl);
      }
    };
  }, []);

  const updateDraft = useCallback(
    (localId: string, updater: (prev: DraftAttachment) => DraftAttachment) => {
      setDrafts((prev) =>
        prev.map((item) => (item.localId === localId ? updater(item) : item))
      );
    },
    []
  );

  const runConfirmUpload = useCallback(
    async (localId: string, attachmentId: string, fileName: string) => {
      updateDraft(localId, (d) => ({
        ...d,
        attachmentId,
        status: "verifying",
        error: undefined,
      }));

      const socket = getSocket();
      const confirmRes = await new Promise<{
        ok: boolean;
        attachment?: MessageAttachment;
        retryable?: boolean;
        error?: string;
      }>((resolve) => {
        socket.emit("confirm_upload", { attachmentId }, resolve);
      });

      if (!confirmRes.ok || !confirmRes.attachment) {
        const msg = confirmRes.error || "Upload verification failed.";
        if (confirmRes.retryable) {
          updateDraft(localId, (d) => ({
            ...d,
            attachmentId,
            status: "verify-retry",
            error: msg,
          }));
          setAnnouncement(`Verification delayed for ${fileName}: ${msg}`);
          return;
        }
        updateDraft(localId, (d) => ({
          ...d,
          status: "error",
          error: msg,
        }));
        setAnnouncement(`Upload failed for ${fileName}: ${msg}`);
        return;
      }

      updateDraft(localId, (d) => ({
        ...d,
        attachmentId,
        status: "ready",
        progress: 100,
        error: undefined,
        attachment: confirmRes.attachment,
      }));
    },
    [updateDraft]
  );

  const uploadSingleFile = useCallback(
    async (localId: string, file: File, targetRoomId: string) => {
      const socket = getSocket();

      const reqRes = await new Promise<{
        ok: boolean;
        attachmentId?: string;
        uploadUrl?: string;
        upload?: UploadInstruction;
        error?: string;
      }>((resolve) => {
        socket.emit(
          "request_upload",
          {
            roomId: targetRoomId,
            fileName: file.name || "image",
            mime: file.type as AllowedImageMime,
            size: file.size,
          },
          resolve
        );
      });

      const instruction: UploadInstruction | undefined =
        reqRes.upload ??
        (reqRes.uploadUrl
          ? {
              kind: "r2-put",
              uploadUrl: reqRes.uploadUrl,
              expiresAt: "",
            }
          : undefined);

      if (!reqRes.ok || !reqRes.attachmentId || !instruction) {
        const msg = reqRes.error || "Upload request rejected.";
        updateDraft(localId, (d) => ({ ...d, status: "error", error: msg }));
        setAnnouncement(`Upload failed for ${file.name}: ${msg}`);
        return;
      }

      updateDraft(localId, (d) => ({
        ...d,
        attachmentId: reqRes.attachmentId,
      }));

      try {
        if (instruction.kind === "cloudinary-post") {
          await uploadToCloudinaryPost(instruction, file, (progress) => {
            updateDraft(localId, (d) => ({ ...d, progress }));
          });
        } else {
          await uploadToR2Put(
            instruction.uploadUrl,
            file,
            file.type,
            (progress) => {
              updateDraft(localId, (d) => ({ ...d, progress }));
            }
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not upload image.";
        updateDraft(localId, (d) => ({ ...d, status: "error", error: msg }));
        setAnnouncement(`Upload failed for ${file.name}: ${msg}`);
        return;
      }

      await runConfirmUpload(localId, reqRes.attachmentId, file.name || "image");
    },
    [runConfirmUpload, updateDraft]
  );

  const retryConfirm = useCallback(
    (localId: string) => {
      const target = draftsRef.current.find((d) => d.localId === localId);
      if (!target || target.status !== "verify-retry" || !target.attachmentId) {
        return;
      }
      void runConfirmUpload(localId, target.attachmentId, target.fileName);
    },
    [runConfirmUpload]
  );

  const addFiles = useCallback(
    (incoming: FileList | File[]) => {
      if (!enabled || !connected) return;
      const files = Array.from(incoming);
      if (files.length === 0) return;

      const activeCount = draftsRef.current.filter(
        (d) => d.status !== "error"
      ).length;
      let remainingSlots = Math.max(0, MAX_ATTACHMENTS_PER_MESSAGE - activeCount);

      for (const file of files) {
        const localId = `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const previewUrl =
          typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
            ? URL.createObjectURL(file)
            : "";

        if (remainingSlots <= 0) {
          const msg = `At most ${MAX_ATTACHMENTS_PER_MESSAGE} images per message.`;
          setDrafts((prev) => [
            ...prev,
            {
              localId,
              fileName: file.name || "image",
              previewUrl,
              progress: 0,
              status: "error",
              error: msg,
            },
          ]);
          setAnnouncement(msg);
          continue;
        }

        if (!isAllowedImageMime(file.type)) {
          const msg = "Only PNG, JPEG, WebP, and GIF images are supported.";
          setDrafts((prev) => [
            ...prev,
            {
              localId,
              fileName: file.name || "image",
              previewUrl,
              progress: 0,
              status: "error",
              error: msg,
            },
          ]);
          setAnnouncement(`Upload failed for ${file.name}: ${msg}`);
          continue;
        }

        if (file.size < 1 || file.size > MAX_ATTACHMENT_SIZE_BYTES) {
          const msg = "Image must be 5 MB or smaller.";
          setDrafts((prev) => [
            ...prev,
            {
              localId,
              fileName: file.name || "image",
              previewUrl,
              progress: 0,
              status: "error",
              error: msg,
            },
          ]);
          setAnnouncement(`Upload failed for ${file.name}: ${msg}`);
          continue;
        }

        remainingSlots -= 1;
        setDrafts((prev) => [
          ...prev,
          {
            localId,
            fileName: file.name || "image",
            previewUrl,
            progress: 0,
            status: "uploading",
          },
        ]);

        void uploadSingleFile(localId, file, roomId);
      }
    },
    [connected, enabled, roomId, uploadSingleFile]
  );

  const removeDraft = useCallback((localId: string) => {
    setDrafts((prev) => {
      const target = prev.find((d) => d.localId === localId);
      if (target) revokeUrl(target.previewUrl);
      return prev.filter((d) => d.localId !== localId);
    });
  }, []);

  const clearDrafts = useCallback(() => {
    for (const d of draftsRef.current) {
      revokeUrl(d.previewUrl);
    }
    setDrafts([]);
  }, []);

  const hasUploading = useMemo(
    () =>
      drafts.some(
        (d) =>
          d.status === "uploading" ||
          d.status === "verifying" ||
          d.status === "verify-retry"
      ),
    [drafts]
  );

  const readyAttachments = useMemo(
    () =>
      drafts
        .filter((d) => d.status === "ready" && d.attachment)
        .map((d) => d.attachment!),
    [drafts]
  );

  return {
    drafts,
    hasUploading,
    readyAttachments,
    announcement,
    addFiles,
    retryConfirm,
    removeDraft,
    clearDrafts,
  };
}
