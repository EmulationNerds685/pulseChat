# PulseChat Accessibility (WCAG 2.2 AA)

This document records the accessibility architecture, automated checks, manual verification checklist, and known gaps for PulseChat.

---

## 1. What Is Covered

- **Landmarks & Headings**
  - Focus-visible **"Skip to chat"** link as the first focusable element in `ChatWorkspace`, targeting `<main id="chat-main" aria-label="Chat feed">`.
  - One `<h1>` per screen (`RoomHeader` channel name in the workspace; `PulseChat` wordmark on sign-in, auth error, 404, and error boundary views) with logical heading order (`h1` → `h2`).
  - Distinct labelled landmarks: `<aside aria-label="Channels">` with `<nav aria-label="Channels">` and `<nav aria-label="Direct messages">`, `<main aria-label="Chat feed">`, and `<aside aria-label="Online users">` (omitted in DMs).
  - Unique `document.title` per route and active room/DM (`Sign in · PulseChat`, `#room · PulseChat`, `Peer Name · PulseChat`, `Authentication Error · PulseChat`, `Page Not Found · PulseChat`, with `(N)` unread prefix when hidden).

- **Keyboard Operability**
  - Visible `:focus-visible` ring (`2px solid --accent-hover`) across all interactive controls, including text inputs and modal fields.
  - Roving `tabIndex` with `ArrowUp` / `ArrowDown` / `Home` / `End` in `RoomList` and `DmList`, and arrow-key navigation in `ProfileModal`'s `Avatar style` and `Initials color` radiogroups.
  - `NewDmModal` implements an ARIA `combobox` / `listbox` (`aria-expanded`, `aria-controls`, `aria-activedescendant`, `ArrowUp`/`ArrowDown`/`Enter`/`Escape`) with polite `aria-live` result-count and error announcements.
  - `Modal` and `Drawer` primitives provide focus traps, `Escape` dismissal, scrim click dismissal, and focus restoration to the triggering element.
  - `Escape` dismisses the message action toolbar, `<640px` message/header overflow menus (`role="menu"` with `ArrowUp`/`ArrowDown`), 8-emoji reaction picker (`ArrowLeft`/`ArrowRight`), inline edit mode, `"Replying to"` bar, `"Seen by"` reader popover, and `@mention` listbox.
  - `ImageLightbox` uses the `Modal` primitive (focus trap, `Escape` dismiss, focus restore) plus `ArrowLeft`/`ArrowRight` navigation between multi-image attachments.
  - `MessageComposer` documents `Enter` / `Shift+Enter` and `@mention` via `aria-describedby`, highlights focus on the outer composer container (while preserving Windows High Contrast outlines), and guards against sending during IME composition.

- **Screen Reader Semantics**
  - Dedicated `role="log" aria-live="polite" aria-relevant="additions"` region in `MessageFeed` announces only newly arriving non-deleted messages from other users (truncated to 160 characters), skipping initial history loads, history prepends, own messages, edits, reactions, and remote deletes.
  - Caller-initiated message deletion announces `"Message deleted"` once in a polite `aria-live` region; upload failures announce politely (`"Upload failed for …"`).
  - Reaction chips expose `aria-pressed` and descriptive `aria-label` (e.g., `"👍 3 reactions, including you"`).
  - Markdown headings (`#`–`######`) render as bold `<p>` elements so user messages never disrupt page heading hierarchy; links expose their destination hostname on hover/focus and via screen-reader text.
  - Broken attachment images render an accessible fallback (`"Image unavailable: <fileName>"`).
  - `TypingIndicator` debounces live-region announcements (400ms) in a polite `aria-live` region.
  - `ConnectionBanner` and `NoticeBanner` use `role="status"` (`aria-live="polite"`).
  - Icon-only buttons use TypeScript-enforced `IconButton` with required `aria-label`; decorative icons and adjacent avatars use `aria-hidden="true"` / `alt=""`.
  - Active room and DM use `aria-current="page"`; room online counts include screen-reader text (`"3 online"`); `DmList` items include screen-reader presence and unread text (`", online"`, `", offline"`, `", N unread messages"`).
  - `Avatar` presence dots do not rely solely on color: online renders a filled dot (`bg-success`), while offline renders a hollow bordered dot (`bg-surface border border-text-muted`) paired with adjacent `"Online"` / `"Offline"` text or `sr-only` labels.

- **Contrast, Target Size, Motion & Forced Colors**
  - All 23 declared text/background color pairs and 7 UI/focus pairs in `src/app/globals.css` are programmatically tested against `>= 4.5:1` (text) and `>= 3.0:1` (UI components & focus rings).
  - Interactive controls meet WCAG 2.2 `24×24` CSS px minimum (with `>= 40px` tap targets on primary mobile controls).
  - `prefers-reduced-motion` disables CSS animations, skeleton pulse (`motion-safe:animate-pulse`), typing dot bounce (`motion-safe:animate-bounce`), and smooth scrolling.
  - `@media (forced-colors: active)` rules preserve focus outlines, active channel borders, dialogs, menus, switches, and radio controls in Windows High Contrast mode.

---

## 2. How to Run Automated A11y Tests

```bash
# Run the full test suite (includes axe-core + WCAG contrast tests)
npm test

# Run only the accessibility & Step 8a–8d axe tests
npx vitest run tests/a11y-axe.test.tsx tests/a11y-contrast.test.ts tests/step8a-client.test.tsx tests/step8b-client.test.tsx tests/step8c-markdown.test.tsx tests/step8c-uploads-client.test.tsx tests/step8d-dm-client.test.tsx
```

- [tests/a11y-axe.test.tsx](tests/a11y-axe.test.tsx): runs `axe-core` via `vitest-axe` across Sign-in, Auth Error, 404, Error Boundary, Workspace Shell, `CreateRoomModal`, `EditRoomModal`, `DeleteRoomDialog`, `ProfileModal`, Drawer, `MessageFeed`, and `MessageComposer`, plus roving `tabIndex` and live-log announcement tests. (`DeleteMessageDialog`, `ImageLightbox`, and `NewDmModal` are covered by axe tests in `tests/step8b-client.test.tsx`, `tests/step8c-uploads-client.test.tsx`, and `tests/step8d-dm-client.test.tsx`.)
- [tests/a11y-contrast.test.ts](tests/a11y-contrast.test.ts): parses `:root` color tokens directly from `src/app/globals.css` (including alpha-blended soft status surfaces) and fails if any text pair drops below `4.5:1` or any UI/focus pair drops below `3.0:1`.

---

## 3. Manual Verification Checklist

Automated tools catch ~30–40% of accessibility issues. Run these manual passes before major releases (dev fixtures are available at `/dev/ui`, `/dev/chat`, `/dev/shell`, and `/dev/states`):

- [ ] **Keyboard-only pass:** Tab from page load through `"Skip to chat"`, channel list & DM list (`ArrowUp`/`ArrowDown`/`Home`/`End`), header actions, message action toolbar (`Escape` to dismiss), composer (`Enter` / `Shift+Enter`), modals (`Tab` trap + `Escape` + focus restore), and mobile drawers.
- [ ] **Interactive popovers, comboboxes & lightbox:** Verify `@mention` autocomplete combobox (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), 8-emoji reaction picker (`ArrowLeft`/`ArrowRight`/`Escape`), `"Seen by"` reader popover (click/focus + `Escape`), `NewDmModal` DM search combobox (`ArrowUp`/`ArrowDown`/`Enter`/`Escape` + result-count announcements), and `ImageLightbox` (`ArrowLeft`/`ArrowRight`, focus trap, `Escape`, focus restore).
- [ ] **Screen reader pass (NVDA on Windows / VoiceOver on macOS/iOS):** Verify new incoming messages from another tab announce once (`"Sender: message"`), own messages and history prepends do not announce, typing indicator announces without chatter, upload errors announce politely (`"Upload failed for …"`), and modal titles/descriptions/errors are read.
- [ ] **200% browser zoom & 320px reflow:** Verify no horizontal scrollbar, no clipped buttons, and readable text at 200% zoom and 320px–1280px viewports.
- [ ] **Windows High Contrast (`forced-colors: active`):** Verify focus outlines, active channel indicator, modal borders, and toggle switches remain clearly visible.
- [ ] **Reduced motion (`prefers-reduced-motion: reduce`):** Verify skeleton shimmer, typing dots, and smooth scroll are disabled.

---

## 4. Known Gaps (Honest Status)

- **Live screen-reader testing (NVDA / VoiceOver / TalkBack):** Not yet manually verified with assistive technology; only DOM semantics and `axe-core` rules are verified in `jsdom`.
- **Visual browser verification of `forced-colors` and 200% zoom:** CSS rules are implemented, but visual rendering in Windows High Contrast and 200% zoom still requires a manual browser pass.
- **Avatar swatch colors with initials:** The 8 user-selectable avatar swatch colors (`#6366f1`, `#ec4899`, `#10b981`, `#f59e0b`, `#06b6d4`, `#8b5cf6`, `#f43f5e`, `#3b82f6`) are decorative avatars paired with adjacent text names (`aria-hidden="true"` when adjacent); bright swatches such as amber or cyan have lower contrast for white initials if viewed standalone.
- **Mobile virtual keyboard viewport behavior:** Uses `h-dvh` and `env(safe-area-inset-bottom)`; physical iOS Safari / Android Chrome soft-keyboard testing is recommended.
