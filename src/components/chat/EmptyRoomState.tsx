"use client";

import { Hash, Lock } from "lucide-react";

interface EmptyRoomStateProps {
  roomName: string;
  isPrivate: boolean;
}

export default function EmptyRoomState({
  roomName,
  isPrivate,
}: EmptyRoomStateProps) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4">
      <div className="h-12 w-12 rounded-card bg-surface border border-border flex items-center justify-center text-accent-text mb-3">
        {isPrivate ? (
          <Lock className="h-6 w-6" />
        ) : (
          <Hash className="h-6 w-6" />
        )}
      </div>
      <h3 className="text-base font-semibold text-text">
        Welcome to{" "}
        <span className="font-mono">
          {isPrivate ? roomName : `#${roomName}`}
        </span>
      </h3>
      <p className="text-sm text-text-muted mt-1 max-w-sm">
        This is the beginning of the conversation. Send a message below to get
        started!
      </p>
    </div>
  );
}
