import type { ReactNode } from "react";
import { MessageSquare } from "lucide-react";
import { cn } from "@/lib/cn";

export interface AuthCardProps {
  subtitle: string;
  glowTone?: "accent" | "danger";
  children: ReactNode;
}

export default function AuthCard({
  subtitle,
  glowTone = "accent",
  children,
}: AuthCardProps) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-canvas p-4 relative overflow-hidden">
      <div
        className={cn(
          "pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-[36rem] rounded-full blur-3xl",
          glowTone === "danger" ? "bg-danger-soft" : "bg-accent-soft"
        )}
      />

      <div className="w-full max-w-md rounded-card border border-border bg-surface/80 backdrop-blur-xl p-7 shadow-2xl relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-control bg-accent-soft border border-accent-text/30 flex items-center justify-center text-accent-text">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-text">
              PulseChat
            </h1>
            <p className="text-xs text-text-muted">{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
