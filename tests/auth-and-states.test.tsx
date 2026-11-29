// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuthErrorView from "@/components/AuthErrorView";
import JoinScreen from "@/components/JoinScreen";
import { SystemSummaryPill } from "@/components/chat/SystemMessage";
import WorkspaceSkeleton, {
  MessageFeedSkeleton,
  OnlineUsersSkeleton,
} from "@/components/chat/WorkspaceSkeleton";
import { getAuthErrorInfo, KNOWN_AUTH_ERROR_CODES } from "@/lib/authErrors";
import type { ChatMessage } from "@/types/chat";

vi.mock("next-auth/react", () => ({
  signIn: vi.fn(() => new Promise(() => {})),
}));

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
  vi.restoreAllMocks();
});

describe("getAuthErrorInfo & AuthErrorView", () => {
  it("maps every known auth error code and falls back cleanly for unknown codes", () => {
    for (const code of KNOWN_AUTH_ERROR_CODES) {
      const info = getAuthErrorInfo(code);
      expect(info.code).toBe(code);
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.description.length).toBeGreaterThan(0);
    }

    const fallback = getAuthErrorInfo("SomethingUnexpected");
    expect(fallback.code).toBe("SomethingUnexpected");
    expect(fallback.title).toBe("Unable to sign in");
  });

  it("renders AuthErrorView with mapped copy, mono error code, and Back to sign in link", () => {
    for (const code of [...KNOWN_AUTH_ERROR_CODES, undefined]) {
      const { unmount } = render(<AuthErrorView errorCode={code} />);
      const expected = getAuthErrorInfo(code);
      expect(screen.getByText(expected.title)).toBeTruthy();
      expect(screen.getByText(expected.description)).toBeTruthy();
      expect(screen.getByText(expected.code)).toBeTruthy();
      expect(screen.getByRole("link", { name: "Back to sign in" })).toBeTruthy();
      unmount();
    }
  });
});

describe("JoinScreen", () => {
  it("renders GitHub and Google buttons and enters Redirecting state on click", () => {
    render(<JoinScreen />);
    const ghButton = screen.getByRole("button", {
      name: "Continue with GitHub",
    }) as HTMLButtonElement;
    const googleButton = screen.getByRole("button", {
      name: "Continue with Google",
    }) as HTMLButtonElement;

    fireEvent.click(ghButton);
    expect(screen.getByText("Redirecting…")).toBeTruthy();
    expect(ghButton.disabled).toBe(true);
    expect(googleButton.disabled).toBe(true);
  });

  it("renders error alert when error prop is provided", () => {
    render(<JoinScreen error="Your session expired. Please sign in again." />);
    expect(screen.getByRole("alert").textContent).toContain(
      "Your session expired. Please sign in again."
    );
  });
});

describe("Skeletons accessibility & SystemSummaryPill", () => {
  it("exposes role=status and aria-busy=true on Workspace, Feed, and OnlineUsers skeletons", () => {
    const { rerender } = render(<WorkspaceSkeleton />);
    expect(
      screen.getByRole("status", { name: "Loading workspace" }).getAttribute(
        "aria-busy"
      )
    ).toBe("true");

    rerender(<MessageFeedSkeleton />);
    expect(
      screen.getByRole("status", { name: "Loading messages" }).getAttribute(
        "aria-busy"
      )
    ).toBe("true");

    rerender(<OnlineUsersSkeleton />);
    expect(
      screen.getByRole("status", { name: "Loading online users" }).getAttribute(
        "aria-busy"
      )
    ).toBe("true");
  });

  it("expands and collapses a 3+ system message summary pill on click", () => {
    const items: ChatMessage[] = [
      {
        id: "s1",
        type: "system",
        sender: "System",
        content: "Sam joined #general",
        roomId: "general",
        timestamp: "2026-11-29T10:01:00.000Z",
      },
      {
        id: "s2",
        type: "system",
        sender: "System",
        content: "Maya joined #general",
        roomId: "general",
        timestamp: "2026-11-29T10:02:00.000Z",
      },
      {
        id: "s3",
        type: "system",
        sender: "System",
        content: "Sam left the chat",
        roomId: "general",
        timestamp: "2026-11-29T10:03:00.000Z",
      },
    ];

    render(
      <SystemSummaryPill
        label="3 people joined or left"
        timestamp="2026-11-29T10:03:00.000Z"
        items={items}
      />
    );

    const toggle = screen.getByRole("button", {
      name: /3 people joined or left/,
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Sam joined #general")).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Sam joined #general")).toBeTruthy();
    expect(screen.getByText("Maya joined #general")).toBeTruthy();
  });
});
