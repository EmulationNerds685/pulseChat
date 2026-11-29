"use client";

interface MobileOverlayProps {
  showRoomsDrawer: boolean;
  showUsersDrawer: boolean;
  onClose: () => void;
}

export default function MobileOverlay({
  showRoomsDrawer,
  showUsersDrawer,
  onClose,
}: MobileOverlayProps) {
  if (!showRoomsDrawer && !showUsersDrawer) return null;

  return (
    <div
      className={`fixed inset-0 z-30 bg-overlay backdrop-blur-xs ${
        showUsersDrawer ? "xl:hidden" : "lg:hidden"
      }`}
      onClick={onClose}
    />
  );
}
