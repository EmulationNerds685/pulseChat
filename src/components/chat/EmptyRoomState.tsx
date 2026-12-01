"use client";

import { Hash, Lock, MessageSquare } from "lucide-react";

interface EmptyRoomStateProps {
  roomName: string;
  isPrivate: boolean;
  isDirect?: boolean;
}

export default function EmptyRoomState({
  roomName,
  isPrivate,
  isDirect = false,
}: EmptyRoomStateProps) {
  if (isDirect) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
        <div className="h-14 w-14 rounded-card bg-accent-soft border border-accent-hover/25 flex items-center justify-center text-accent-text mb-4">
          <MessageSquare className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-text">{roomName}</h2>
        <p className="text-sm text-text-muted mt-1.5 max-w-md leading-relaxed">
          This is the start of your conversation with {roomName}.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
      <div className="h-14 w-14 rounded-card bg-accent-soft border border-accent-hover/25 flex items-center justify-center text-accent-text mb-4">
        {isPrivate ? (
          <Lock className="h-6 w-6" aria-hidden="true" />
        ) : (
          <Hash className="h-6 w-6" aria-hidden="true" />
        )}
      </div>
      <h2 className="text-lg font-semibold text-text">
        Welcome to{" "}
        <span className="font-mono text-accent-text">
          {isPrivate ? roomName : `#${roomName}`}
        </span>
      </h2>
      <p className="text-sm text-text-muted mt-1.5 max-w-md leading-relaxed">
        {isPrivate
          ? "This is the beginning of this private room. Send a message below to get started."
          : "This is the beginning of the conversation. Send a message below to get started."}
      </p>
    </div>
  );
}
