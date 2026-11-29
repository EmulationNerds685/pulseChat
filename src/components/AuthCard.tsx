import type { ReactNode } from "react";
import { Hash, Lock, MessageSquare } from "lucide-react";
import MessageItem from "@/components/chat/MessageItem";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/types/chat";

export interface AuthCardProps {
  subtitle: string;
  glowTone?: "accent" | "warning" | "danger";
  showPreview?: boolean;
  children: ReactNode;
}

const PREVIEW_MESSAGES: ChatMessage[] = [
  {
    id: "preview-1",
    type: "message",
    sender: "Maya Lin",
    userId: "preview-maya",
    avatarColor: "#ec4899",
    content: "Pushed the private room permissions update to #engineering.",
    roomId: "engineering",
    timestamp: "2026-11-29T10:14:00.000Z",
  },
  {
    id: "preview-2",
    type: "message",
    sender: "You",
    userId: "preview-me",
    avatarColor: "#6366f1",
    content: "Nice! History loaded right away when I switched rooms.",
    roomId: "engineering",
    timestamp: "2026-11-29T10:15:00.000Z",
  },
  {
    id: "preview-3",
    type: "message",
    sender: "Alex Rivera",
    userId: "preview-alex",
    avatarColor: "#10b981",
    content: "Ready to review in #design-critique whenever you are.",
    roomId: "engineering",
    timestamp: "2026-11-29T10:16:00.000Z",
  },
];

function ChatPreviewPane() {
  return (
    <div
      aria-hidden="true"
      className="hidden md:flex flex-col justify-between rounded-card border border-border bg-surface/75 p-5 shadow-2xl pointer-events-none select-none overflow-hidden"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Hash className="h-4 w-4 text-accent-text shrink-0" />
            <span className="font-mono text-sm font-semibold text-text truncate">
              engineering
            </span>
          </div>
          <div className="flex items-center -space-x-1.5">
            <Avatar name="Maya Lin" color="#ec4899" size="sm" />
            <Avatar name="Alex Rivera" color="#10b981" size="sm" />
            <Avatar name="Sam Park" color="#06b6d4" size="sm" />
          </div>
        </div>

        <div className="space-y-1">
          {PREVIEW_MESSAGES.map((msg) => (
            <MessageItem
              key={msg.id}
              message={msg}
              isMe={msg.userId === "preview-me"}
              isFirstInGroup={true}
              isLastInGroup={true}
            />
          ))}
        </div>
      </div>

      <div className="mt-5 pt-3 border-t border-border flex flex-wrap items-center gap-2 text-2xs text-text-muted">
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas/70 px-2.5 py-1">
          <Hash className="h-3 w-3 text-accent-text" />
          Real-time rooms
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas/70 px-2.5 py-1">
          <Lock className="h-3 w-3 text-accent-text" />
          Private channels
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas/70 px-2.5 py-1">
          Persistent history
        </span>
      </div>
    </div>
  );
}

export default function AuthCard({
  subtitle,
  glowTone = "accent",
  showPreview = false,
  children,
}: AuthCardProps) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-canvas px-4 py-8 relative overflow-x-hidden overflow-y-auto">
      {/* Static ambient glow (respects prefers-reduced-motion) */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-80 w-[34rem] max-w-[90vw] rounded-full blur-3xl",
          glowTone === "danger"
            ? "bg-danger-soft"
            : glowTone === "warning"
              ? "bg-warning-soft"
              : "bg-accent-soft"
        )}
      />

      <div
        className={cn(
          "w-full relative z-10",
          showPreview
            ? "max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch"
            : "max-w-md"
        )}
      >
        <div className="w-full rounded-card border border-border bg-surface/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl flex flex-col justify-center">
          <div className="flex items-center gap-3.5 mb-6">
            <div className="h-11 w-11 rounded-xl bg-accent-soft border border-accent-hover/35 flex items-center justify-center text-accent-text shrink-0">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-text">
                PulseChat
              </h1>
              <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>
            </div>
          </div>

          {children}
        </div>

        {showPreview && <ChatPreviewPane />}
      </div>
    </div>
  );
}
