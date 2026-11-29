"use client";

import { Skeleton } from "@/components/ui";

export function MessageFeedSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading messages"
      className="flex-1 overflow-hidden px-4 py-5 space-y-5"
    >
      {/* Other user message */}
      <div className="flex items-start gap-2.5">
        <Skeleton className="h-8 w-8 rounded-full shrink-0" />
        <div className="space-y-1.5 flex-1 max-w-md">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-12 w-full rounded-bubble" />
        </div>
      </div>

      {/* Own message */}
      <div className="flex justify-end">
        <Skeleton className="h-10 w-56 rounded-bubble" />
      </div>

      {/* Other user grouped message */}
      <div className="flex items-start gap-2.5">
        <Skeleton className="h-8 w-8 rounded-full shrink-0" />
        <div className="space-y-1.5 flex-1 max-w-sm">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-10 w-full rounded-bubble" />
          <Skeleton className="h-8 w-4/5 rounded-bubble" />
        </div>
      </div>

      {/* Own message */}
      <div className="flex justify-end">
        <Skeleton className="h-14 w-64 rounded-bubble" />
      </div>
    </div>
  );
}

export function OnlineUsersSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading online users"
      className="space-y-2.5 p-3"
    >
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-2.5 px-2 py-1">
          <Skeleton className="h-7 w-7 rounded-full shrink-0" />
          <Skeleton className="h-3.5 w-28" />
        </div>
      ))}
    </div>
  );
}

export default function WorkspaceSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading workspace"
      className="h-dvh flex bg-canvas text-text overflow-hidden"
    >
      {/* Left sidebar skeleton (lg+) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-surface border-r border-border flex-col">
        <div className="h-14 px-4 border-b border-border flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 rounded-control" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex-1 p-3 space-y-2">
          <Skeleton className="h-3 w-16 mb-3" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-9 w-full rounded-control" />
          ))}
        </div>
        <div className="p-3 border-t border-border flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 rounded-full" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-2.5 w-16" />
          </div>
        </div>
      </aside>

      {/* Center feed skeleton */}
      <main className="flex-1 flex flex-col min-w-0 bg-canvas">
        <div className="h-14 px-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-8 w-16 rounded-control xl:hidden" />
        </div>

        <MessageFeedSkeleton />

        <div className="px-4 pb-4 pt-2 shrink-0">
          <Skeleton className="h-12 w-full rounded-card" />
        </div>
      </main>

      {/* Right sidebar skeleton (xl+) */}
      <aside className="hidden xl:flex w-60 shrink-0 bg-surface border-l border-border flex-col">
        <div className="h-14 px-4 border-b border-border flex items-center">
          <Skeleton className="h-4 w-24" />
        </div>
        <OnlineUsersSkeleton />
      </aside>
    </div>
  );
}
