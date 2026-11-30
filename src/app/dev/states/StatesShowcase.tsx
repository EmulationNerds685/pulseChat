"use client";

import { useRef, useState } from "react";
import { AppErrorView } from "@/app/error";
import NotFound from "@/app/not-found";
import AuthErrorView from "@/components/AuthErrorView";
import JoinScreen from "@/components/JoinScreen";
import MessageFeed from "@/components/chat/MessageFeed";
import WorkspaceSkeleton, {
  MessageFeedSkeleton,
  OnlineUsersSkeleton,
} from "@/components/chat/WorkspaceSkeleton";
import { Button } from "@/components/ui";
import { KNOWN_AUTH_ERROR_CODES } from "@/lib/authErrors";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/types/chat";

type ActiveTab =
  | "signin"
  | "auth-errors"
  | "skeletons"
  | "error-boundary"
  | "not-found"
  | "system-noise";

const SYSTEM_NOISE_MESSAGES: ChatMessage[] = [
  {
    id: "sn-own-join",
    type: "system",
    sender: "System",
    content: "Alex Rivera joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:00:00.000Z",
  },
  {
    id: "sn-1",
    type: "message",
    sender: "Maya Lin",
    userId: "u-maya",
    avatarColor: "#ec4899",
    content:
      "Notice that your own join message above was filtered out, Techkiee_bot's quick join+leave collapsed into one pill, and the 4-person churn run below collapsed into an expandable summary!",
    roomId: "general",
    timestamp: "2026-11-29T10:01:00.000Z",
  },
  {
    id: "sn-bot-join",
    type: "system",
    sender: "System",
    content: "Techkiee_bot joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:02:00.000Z",
  },
  {
    id: "sn-bot-leave",
    type: "system",
    sender: "System",
    content: "Techkiee_bot left #general",
    roomId: "general",
    timestamp: "2026-11-29T10:04:00.000Z",
  },
  {
    id: "sn-2",
    type: "message",
    sender: "Alex Rivera",
    userId: "u-me",
    avatarColor: "#6366f1",
    content: "Super clean! Now here is a burst of 4 system messages:",
    roomId: "general",
    timestamp: "2026-11-29T10:05:00.000Z",
  },
  {
    id: "sn-run-1",
    type: "system",
    sender: "System",
    content: "Sam Park joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:06:00.000Z",
  },
  {
    id: "sn-run-2",
    type: "system",
    sender: "System",
    content: "Jordan Lee joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:07:00.000Z",
  },
  {
    id: "sn-run-3",
    type: "system",
    sender: "System",
    content: "Sam Park left the chat",
    roomId: "general",
    timestamp: "2026-11-29T10:08:00.000Z",
  },
  {
    id: "sn-run-4",
    type: "system",
    sender: "System",
    content: "Chris Wu joined #general",
    roomId: "general",
    timestamp: "2026-11-29T10:09:00.000Z",
  },
];

export default function StatesShowcase() {
  const [tab, setTab] = useState<ActiveTab>("signin");
  const [narrow, setNarrow] = useState(false);
  const [errorCode, setErrorCode] = useState<string>("OAuthAccountNotLinked");
  const [retryCount, setRetryCount] = useState(0);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="min-h-dvh bg-canvas text-text flex flex-col">
      <header className="border-b border-border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-semibold text-text">
            PulseChat —{" "}
            <span className="font-mono text-accent-text">/dev/states</span>{" "}
            Fixture
          </h1>
          <p className="text-xs text-text-muted">
            Inspection harness for sign-in, auth error variants, skeletons,
            error boundary, and system-message collapsing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={tab === "signin" ? "primary" : "secondary"}
            onClick={() => setTab("signin")}
          >
            Sign-In
          </Button>
          <Button
            size="sm"
            variant={tab === "auth-errors" ? "primary" : "secondary"}
            onClick={() => setTab("auth-errors")}
          >
            Auth Errors
          </Button>
          <Button
            size="sm"
            variant={tab === "skeletons" ? "primary" : "secondary"}
            onClick={() => setTab("skeletons")}
          >
            Skeletons
          </Button>
          <Button
            size="sm"
            variant={tab === "error-boundary" ? "primary" : "secondary"}
            onClick={() => setTab("error-boundary")}
          >
            Error Boundary
          </Button>
          <Button
            size="sm"
            variant={tab === "not-found" ? "primary" : "secondary"}
            onClick={() => setTab("not-found")}
          >
            404 Not Found
          </Button>
          <Button
            size="sm"
            variant={tab === "system-noise" ? "primary" : "secondary"}
            onClick={() => setTab("system-noise")}
          >
            System Collapse
          </Button>
          <Button
            size="sm"
            variant={narrow ? "primary" : "secondary"}
            onClick={() => setNarrow((v) => !v)}
          >
            {narrow ? "375px Mobile" : "Desktop"}
          </Button>
        </div>
      </header>

      <div className="flex-1 flex justify-center p-4 overflow-y-auto">
        <div
          className={cn(
            "rounded-card border border-border bg-canvas overflow-hidden transition-all duration-base",
            narrow ? "w-[375px]" : "w-full max-w-5xl"
          )}
        >
          {tab === "signin" && <JoinScreen />}

          {tab === "auth-errors" && (
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface p-3">
                {[...KNOWN_AUTH_ERROR_CODES, "UnknownCustomCode"].map(
                  (code) => (
                    <Button
                      key={code}
                      size="sm"
                      variant={errorCode === code ? "primary" : "secondary"}
                      onClick={() => setErrorCode(code)}
                    >
                      <span className="font-mono text-xs">{code}</span>
                    </Button>
                  )
                )}
              </div>
              <AuthErrorView errorCode={errorCode} />
            </div>
          )}

          {tab === "skeletons" && (
            <div className="space-y-6 p-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">
                  Workspace Shell Skeleton
                </h2>
                <div className="h-[420px] rounded-card border border-border overflow-hidden">
                  <WorkspaceSkeleton />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 rounded-card border border-border bg-canvas">
                  <MessageFeedSkeleton />
                </div>
                <div className="rounded-card border border-border bg-surface">
                  <OnlineUsersSkeleton />
                </div>
              </div>
            </div>
          )}

          {tab === "error-boundary" && (
            <div>
              {retryCount > 0 && (
                <p className="bg-surface border-b border-border px-4 py-2 text-xs text-text-muted text-center">
                  Retry clicked {retryCount} time{retryCount === 1 ? "" : "s"}.
                </p>
              )}
              <AppErrorView onRetry={() => setRetryCount((c) => c + 1)} />
            </div>
          )}

          {tab === "not-found" && <NotFound />}

          {tab === "system-noise" && (
            <div className="h-[540px] flex flex-col">
              <MessageFeed
                feedRef={feedRef}
                messagesEndRef={endRef}
                messages={SYSTEM_NOISE_MESSAGES}
                currentUserId="u-me"
                currentUsername="Alex Rivera"
                socketId="s-me"
                roomName="general"
                isPrivate={false}
                hasMoreHistory={false}
                loadingMoreHistory={false}
                onScroll={() => {}}
                onLoadMore={() => {}}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
