"use client";

import { useEffect, useRef, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";

export interface ConnectionBannerProps {
  connected: boolean;
  recoveryDurationMs?: number;
}

export default function ConnectionBanner({
  connected,
  recoveryDurationMs = 2000,
}: ConnectionBannerProps) {
  const [showRecovered, setShowRecovered] = useState(false);
  const wasDisconnectedRef = useRef(false);

  useEffect(() => {
    if (!connected) {
      wasDisconnectedRef.current = true;
      setShowRecovered(false);
      return;
    }

    if (wasDisconnectedRef.current) {
      wasDisconnectedRef.current = false;
      setShowRecovered(true);
      const timer = setTimeout(() => {
        setShowRecovered(false);
      }, recoveryDurationMs);
      return () => clearTimeout(timer);
    }
  }, [connected, recoveryDurationMs]);

  return (
    <div role="status" aria-live="polite" className="shrink-0">
      {!connected && (
        <div className="flex items-center justify-center gap-2 border-b border-warning/25 bg-warning-soft px-4 py-1.5 text-xs font-medium text-warning-text">
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Reconnecting to server…</span>
        </div>
      )}
      {connected && showRecovered && (
        <div className="flex items-center justify-center gap-2 border-b border-success/25 bg-success-soft px-4 py-1.5 text-xs font-medium text-success">
          <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Back online</span>
        </div>
      )}
    </div>
  );
}
