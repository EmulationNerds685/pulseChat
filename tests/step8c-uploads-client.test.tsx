// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import ImageLightbox from "@/components/chat/ImageLightbox";
import MessageAttachments from "@/components/chat/MessageAttachments";
import MessageComposer from "@/components/chat/MessageComposer";
import type { DraftAttachment } from "@/hooks/useImageUploads";
import type { MessageAttachment } from "@/types/chat";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const sampleAttachments: MessageAttachment[] = [
  {
    id: "att-1",
    url: "https://media.example.com/1.png",
    fileName: "diagram.png",
    width: 800,
    height: 600,
    mime: "image/png",
    size: 12000,
  },
  {
    id: "att-2",
    url: "https://media.example.com/2.png",
    fileName: "screenshot.png",
    width: 600,
    height: 800,
    mime: "image/png",
    size: 24000,
  },
];

describe("Step 8c client: upload UX, attachments grid & lightbox", () => {
  it("hides attach button when uploadsEnabled=false and shows progress, error, and remove when enabled", async () => {
    const onRemoveDraft = vi.fn();
    const { rerender, container } = render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        uploadsEnabled={false}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );
    expect(screen.queryByRole("button", { name: "Attach image" })).toBeNull();

    const drafts: DraftAttachment[] = [
      {
        localId: "d-1",
        fileName: "uploading.png",
        previewUrl: "blob:preview-1",
        progress: 45,
        status: "uploading",
      },
      {
        localId: "d-2",
        fileName: "bad.svg",
        previewUrl: "",
        progress: 0,
        status: "error",
        error: "Only PNG, JPEG, WebP, and GIF images are supported.",
      },
    ];

    rerender(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        uploadsEnabled={true}
        draftAttachments={drafts}
        hasUploading={true}
        uploadAnnouncement="Upload failed for bad.svg"
        onAddFiles={vi.fn()}
        onRemoveDraft={onRemoveDraft}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Attach image" })).toBeTruthy();
    expect(screen.getByText("Uploading 45%")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Only PNG");
    expect(screen.getByText("Upload failed for bad.svg")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove bad.svg" }));
    expect(onRemoveDraft).toHaveBeenCalledWith("d-2");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("renders lazy images with reserved aspect-ratio, broken-image fallback, and keyboard-navigable lightbox", async () => {
    const { container } = render(
      <MessageAttachments attachments={sampleAttachments} isMe={false} />
    );

    const img1 = screen.getByAltText("diagram.png");
    expect(img1.getAttribute("loading")).toBe("lazy");

    // Broken image triggers accessible fallback
    fireEvent.error(img1);
    expect(screen.getByText("Image unavailable: diagram.png")).toBeTruthy();

    // Open lightbox on second image
    fireEvent.click(screen.getByRole("button", { name: "Open image screenshot.png" }));
    expect(screen.getByRole("dialog", { name: "screenshot.png" })).toBeTruthy();
    expect(screen.getByText("2 / 2")).toBeTruthy();

    // Keyboard ArrowLeft navigates to previous image
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("1 / 2")).toBeTruthy();

    // Download link present
    const dl = screen.getByRole("link", { name: "Download" });
    expect(dl.getAttribute("href")).toBe("https://media.example.com/1.png");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("closes ImageLightbox on Escape", () => {
    const onClose = vi.fn();
    render(
      <ImageLightbox
        open={true}
        attachments={sampleAttachments}
        initialIndex={0}
        onClose={onClose}
      />
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders verify-retry state on 429 and retries confirm_upload only without re-uploading", () => {
    const onRetryConfirm = vi.fn();
    const drafts: DraftAttachment[] = [
      {
        localId: "d-retry",
        attachmentId: "att-429",
        fileName: "photo.png",
        previewUrl: "blob:retry-preview",
        progress: 100,
        status: "verify-retry",
        error: "Rate limited",
      },
    ];

    render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        uploadsEnabled={true}
        draftAttachments={drafts}
        hasUploading={true}
        onAddFiles={vi.fn()}
        onRetryConfirm={onRetryConfirm}
        onRemoveDraft={vi.fn()}
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    expect(screen.getByRole("alert").textContent).toContain(
      "Uploaded, verifying failed"
    );
    const retryBtn = screen.getByRole("button", {
      name: "Retry verification for photo.png",
    });
    fireEvent.click(retryBtn);
    expect(onRetryConfirm).toHaveBeenCalledWith("d-retry");
  });
});
