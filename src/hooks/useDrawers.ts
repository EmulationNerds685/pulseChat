import { useCallback, useEffect, useState } from "react";

interface UseDrawersOptions {
  currentRoomId: string;
  onEscapeTopLayer?: () => boolean;
}

export function useDrawers({
  currentRoomId,
  onEscapeTopLayer,
}: UseDrawersOptions) {
  const [showRoomsDrawer, setShowRoomsDrawer] = useState(false);
  const [showUsersDrawer, setShowUsersDrawer] = useState(false);

  useEffect(() => {
    setShowRoomsDrawer(false);
    setShowUsersDrawer(false);
  }, [currentRoomId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (onEscapeTopLayer?.()) return;
      if (showRoomsDrawer || showUsersDrawer) {
        setShowRoomsDrawer(false);
        setShowUsersDrawer(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onEscapeTopLayer, showRoomsDrawer, showUsersDrawer]);

  const openRoomsDrawer = useCallback(() => setShowRoomsDrawer(true), []);
  const closeRoomsDrawer = useCallback(() => setShowRoomsDrawer(false), []);
  const toggleUsersDrawer = useCallback(
    () => setShowUsersDrawer((v) => !v),
    []
  );
  const closeUsersDrawer = useCallback(() => setShowUsersDrawer(false), []);
  const closeAllDrawers = useCallback(() => {
    setShowRoomsDrawer(false);
    setShowUsersDrawer(false);
  }, []);

  return {
    showRoomsDrawer,
    showUsersDrawer,
    openRoomsDrawer,
    closeRoomsDrawer,
    toggleUsersDrawer,
    closeUsersDrawer,
    closeAllDrawers,
  };
}
