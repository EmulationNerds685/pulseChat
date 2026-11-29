import { useCallback, useEffect, useRef } from "react";
import { TYPING_TIMEOUT_MS } from "@/types/constants";

interface UseTypingEmitterOptions {
  currentRoomId: string;
  onTypingStart: () => void;
  onTypingStop: () => void;
}

export function useTypingEmitter({
  currentRoomId,
  onTypingStart,
  onTypingStop,
}: UseTypingEmitterOptions) {
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingStop();
      }
    };
  }, [currentRoomId, onTypingStop]);

  const notifyDraftChange = useCallback(
    (value: string) => {
      if (value.trim()) {
        if (!isTypingRef.current) {
          isTypingRef.current = true;
          onTypingStart();
        }
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          isTypingRef.current = false;
          onTypingStop();
        }, TYPING_TIMEOUT_MS);
      } else if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingStop();
      }
    },
    [onTypingStart, onTypingStop]
  );

  const stopTyping = useCallback(() => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingStop();
    }
  }, [onTypingStop]);

  return { notifyDraftChange, stopTyping };
}
