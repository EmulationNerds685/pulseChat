# PulseChat UI Architecture & Design System

> Last verified against commit `ea550ab` (Steps 8a, 8b, 8c, 8c.2, and 8d complete).

---

## 1. Overview

PulseChat uses a dark-first developer-tool aesthetic built with **Tailwind CSS v4** (`@theme inline` semantic tokens in `src/app/globals.css`), **Inter** for UI copy, **JetBrains Mono** for channel slugs, timestamps, code blocks, and diagnostic tags, and **lucide-react** icons. All shared UI controls live in `src/components/ui/` and all chat workspace views live in `src/components/chat/`.

---

## 2. Design Tokens (`src/app/globals.css`)

All colors, radii, typography, and motion durations are defined as CSS custom properties under `:root` and exposed to Tailwind v4 via `@theme inline` (structured so a future `[data-theme]` light theme can override `:root` without touching JSX).

### Color Tokens

| Token (`@theme` utility) | CSS Variable | Value | Usage |
| --- | --- | --- | --- |
| `bg-canvas` | `--surface-canvas` | `#09090b` | Page canvas, main message feed, input fields inside modals |
| `bg-surface` | `--surface-base` | `#18181b` | Sidebars, modals, drawers, auth cards, composer container |
| `bg-surface-raised` | `--surface-raised` | `#27272a` | Other-user message bubbles, secondary buttons, badges, skeletons |
| `bg-overlay` | `--surface-overlay` | `rgb(0 0 0 / 0.6)` | Modal & drawer backdrop scrim |
| `border-border` | `--border-default` | `#27272a` | Hairline dividers, card/bubble/input borders |
| `border-border-strong` | `--border-strong` | `#3f3f46` | Secondary button borders, hover border emphasis |
| `text-text` | `--text-primary` | `#f4f4f5` | Primary headings, message text, active nav labels |
| `text-text-secondary` | `--text-secondary` | `#c4c4cc` | Sender names, modal descriptions, inactive nav items |
| `text-text-muted` | `--text-muted` | `#94949e` | Timestamps, helper text, system pills, section headers (all ≥ 4.5:1 AA) |
| `bg-accent` | `--accent-base` | `#4f46e5` | Primary buttons, own message bubbles, jump-to-latest pill, accent badges |
| `bg-accent-hover` | `--accent-hover` | `#6366f1` | Button hover, `:focus-visible` outline (`>= 3:1` on all surfaces) |
| `text-accent-text` | `--accent-text` | `#818cf8` | Channel `#`/`Lock` icons, brand accents, links |
| `bg-accent-soft` | `--accent-soft` | `rgb(79 70 229 / 0.2)` | Active channel pill, focus-within ring, ambient auth glow |
| `text-on-accent` | `--accent-on` | `#ffffff` | Text/icons on accent and danger fills |
| `text-success` / `bg-success-soft` | `--status-success` / `-soft` | `#10b981` / `14%` | Online presence dots, `"Back online"` banner, copy confirmation |
| `text-warning-text` / `bg-warning-soft` | `--status-warning` / `-text` / `-soft` | `#f59e0b` / `#fde68a` / `12%` | Reconnecting banner, auth warning callouts, notice banner |
| `bg-danger` / `text-danger-text` / `bg-danger-soft` | `--status-danger` / `-hover` / `-text` / `-soft` | `#e11d48` / `#f43f5e` / `#fda4af` / `12%` | Destructive CTAs, validation/server error alerts, character limit |

### Typography, Radii & Motion

- **Fonts (`next/font/google`, `display: "swap"`):** `--font-inter` (`font-sans`) and `--font-jetbrains-mono` (`font-mono`), attached to `<html>`.
- **Type Scale:** `text-2xs` (`11px / 16px`, minimum size in the app — timestamps, `(you)`, error codes), `text-xs` (`12px`), `text-sm` (`14px` — messages, nav items, inputs), `text-base` (`16px`), `text-lg` (`18px`), `text-xl` (`20px`).
- **Radii:** `--radius-control` (`0.5rem`), `--radius-card` (`1rem`), `--radius-bubble` (`1rem`, with `4px` corner on the grouped side of message bubbles).
- **Motion:** `--duration-fast` (`150ms`), `--duration-base` (`200ms`).
- **Avatar Swatch Palette (8 colors):** `#6366f1` (Indigo), `#ec4899` (Pink), `#10b981` (Emerald), `#f59e0b` (Amber), `#06b6d4` (Cyan), `#8b5cf6` (Violet), `#f43f5e` (Rose), `#3b82f6` (Blue).

---

## 3. Shared Primitives (`src/components/ui/`)

| Primitive | Key Props & Variants | Accessibility & Behavior |
| --- | --- | --- |
| `Button` | `variant`: `primary \| secondary \| ghost \| danger`; `size`: `sm \| md \| icon`; `loading` | `aria-busy` when loading, `Spinner`, visible `:focus-visible` ring |
| `IconButton` | Requires `aria-label` (TypeScript-enforced) | Wraps `Button size="icon"` |
| `Input` / `Textarea` | `label`, `error`, `hint` | Auto-generated IDs linking `label`, `aria-invalid`, `aria-describedby`, `role="alert"` error |
| `Checkbox` | `label` | Styled native checkbox with visible focus |
| `Badge` | `variant`: `count \| status`; `tone`: `neutral \| accent \| success \| warning \| danger` | `accent` count used for unread/mention channel badges (`99+` cap); room online counts use `neutral` |
| `Avatar` | `name`, `color`, `image`, `avatarMode`, `size` (`sm \| md \| lg`), `status` (`online \| reconnecting \| offline`), `decorative` | Shows OAuth photo only when `avatarMode !== "COLOR"` and `image` exists; `alt=""` + `aria-hidden` when `decorative`; `offline` renders a hollow bordered dot (non-color contrast) |
| `Modal` | `open`, `onClose`, `title`, `description` | Portal to `document.body`, `role="dialog"`, `aria-modal`, focus trap, `Escape` & scrim close, focus restore |
| `Drawer` | `open`, `onClose`, `side` (`left \| right`), `label`, `backdropClassName` | Portal drawer with focus trap, `Escape` & scrim close, focus restore, safe-area inset padding |
| `Skeleton` | `className` | `aria-hidden="true"`, `motion-safe:animate-pulse` (static under reduced motion) |
| `Spinner` | `size` (`sm \| md`) | `aria-hidden="true"`, `animate-spin` |

---

## 4. Screen Inventory

| Route / State | File(s) | Structure |
| --- | --- | --- |
| **Sign-in** (`/`, unauthenticated) | `src/components/JoinScreen.tsx`, `src/components/AuthCard.tsx` | `AuthCard` (`showPreview`) → brand mark + GitHub/Google `Button`s (`Redirecting…` loading state) + README link + non-interactive `MessageItem` preview (`md+`, `aria-hidden`) |
| **Auth Error** (`/auth/error`) | `src/app/auth/error/page.tsx`, `src/components/AuthErrorView.tsx` | `AuthCard` → amber warning callout (`getAuthErrorInfo`) + mono error code + `"Back to sign in"` CTA |
| **Loading** (`loading.tsx` & session loading) | `src/app/loading.tsx`, `src/components/chat/WorkspaceSkeleton.tsx` | 3-column `WorkspaceSkeleton` (`role="status"`, `aria-busy="true"`) |
| **Error Boundary** (`error.tsx`) | `src/app/error.tsx` | `AuthCard` (`glowTone="danger"`) → `"Something went wrong"` + `"Try again"` button |
| **Not Found** (`404`) | `src/app/not-found.tsx` | `AuthCard` → 404 message + `"Back to PulseChat"` link |
| **Main Chat Workspace** (`/`, authenticated) | `src/components/chat/ChatWorkspace.tsx` | Skip link → `ChannelSidebar` (left: Channels + Direct messages) + `<main id="chat-main">` (`RoomHeader`, `ConnectionBanner`, `NoticeBanner`, `MessageFeed`, `JumpToLatestPill`, `TypingIndicator`, `MessageComposer`) + `OnlineUsersSidebar` (right, hidden in DMs) + `Modal` dialogs (Create/Edit/Delete Room, Delete Message, Profile, New DM) |

---

## 5. Chat Component Map (`src/components/chat/`)

- **Layout & Navigation:** `ChatWorkspace` (with feed drag-and-drop overlay when uploads are enabled; hides `OnlineUsersSidebar` and auto-closes the right drawer on mobile in DMs), `ChannelSidebar` (with `"Mark all as read"`, Channels section, and `"Direct messages"` section with `"+"` button; channel filter never hides DMs), `RoomList` (roving `tabIndex` + filter input when `> 8` rooms), `RoomListItem` (`aria-current="page"`, mono name, unread & `@` mention accent badges capped at `99+`, muted online count), `DmList` (`<nav aria-label="Direct messages">`, roving `tabIndex`, `Avatar` online/offline dot, `99+` unread badge, `aria-current="page"`, empty state), `UserFooter`, `OnlineUsersSidebar` (with `OnlineUsersSkeleton` and `avatarMode` support; hidden in DMs), `RoomHeader` (Channel mode: `h1` mono name, `Lock`/`Hash`, inline owner actions at `sm+`, `role="menu"` overflow menu below `640px`, right drawer toggle; DM mode: peer `Avatar` with online/offline dot, peer name `h1`, `"Online"`/`"Offline"` status, `"Hide conversation"` overflow menu, Edit/Delete/Lock/Hash and right online-users toggle hidden).
- **Status:** `ConnectionBanner` (`role="status"`, warning when disconnected, ~2s `"Back online"` on recovery), `NoticeBanner` (dismissible `role="status"`).
- **Feed & Messages:** `MessageFeed` (client-side `transformSystemMessages` + `groupTransformedMessages`, date separators, `Unread` divider, `MessageFeedSkeleton` on room switch, dedicated `role="log" aria-live="polite"` for newly arriving messages from others — edits/reactions/remote deletes are not announced), `MessageItem` (grouped bubbles with `4px` corners, own messages right-aligned without avatar/name, hover/focus/touch action toolbar with Reply/React/Copy/Edit/Delete + `<640px` `role="menu"` overflow, inline edit mode with `(edited)` tooltip, muted `"This message was deleted"` tombstone, reaction chips with `aria-pressed` + 8-emoji picker popover, clickable quote-reply block with jump highlight, delivery status `Sending…` / `Failed` + `Retry`, `text-3xl` borderless emoji-only rendering, borderless standalone image-only rendering, `>1200`-char collapse), `MarkdownContent` (sanitized GFM markdown with `CodeBlockCard` Copy, headings-as-bold, link hostname tooltip, mention chips outside code blocks), `MessageAttachments` (reserved `aspect-ratio` borderless lazy image grid + broken-image fallback), `ImageLightbox` (`Modal` primitive, `ArrowLeft`/`ArrowRight`, download link), `SeenByIndicator` (reciprocal `"Seen by"` line + reader popover in channels; compact `"Seen"` label in DMs), `SystemMessage` + `SystemSummaryPill`, `EmptyRoomState`, `JumpToLatestPill`.
- **Input:** `TypingIndicator` (fixed `h-5` slot, `motion-safe:animate-bounce` dots, 400ms debounced live region), `MessageComposer` (auto-growing textarea to `192px` with `"Send a message"` placeholder and outer-container focus ring, IME-safe `Enter`/`Shift+Enter`, `@mention` combobox/listbox autocomplete disabled in DMs, `"Replying to"` bar with `Escape` cancel, optional Attach `IconButton` + paste-from-clipboard + preview strip with progress/retryable-verify/error/remove hidden when uploads are unconfigured, 90%/100% character counter, disabled `"Reconnecting…"` state).
- **Modals:** `CreateRoomModal` (live `slugifyRoomName` preview, description counter, private switch), `EditRoomModal`, `DeleteRoomDialog` (type-to-confirm room name), `DeleteMessageDialog` (message soft-delete confirmation), `NewDmModal` (debounced 250ms ARIA combobox/listbox search of shared-room users, keyboard nav, polite `aria-live` status, loading/empty/error states), `ProfileModal` (live preview, `OAuth photo` vs. `Color initials` radiogroup, 8-color radio swatch picker, `Send read receipts` switch, opt-in browser mention notifications).

---

## 6. Responsive Behavior & Breakpoints

- **`< 640px` (`sm`):** Owner Edit/Delete actions in `RoomHeader` collapse into a `MoreVertical` overflow menu (`role="menu"`) so 320px–375px headers stay single-row; primary mobile touch targets are `>= 40px`.
- **`< 768px` (`md`):** Sign-in chat preview pane hides (`hidden md:flex`).
- **`< 1024px` (`lg`):** Left `ChannelSidebar` renders inside `<Drawer side="left">` with scrim; static `w-64` sidebar at `lg+`.
- **`< 1280px` (`xl`):** Right `OnlineUsersSidebar` renders inside `<Drawer side="right">` with scrim; static `w-60` sidebar at `xl+`.
- **Safe areas & viewport:** `viewportFit: "cover"`, `h-dvh`, `overflow-x-hidden`, and `env(safe-area-inset-*)` padding on drawers and composer wrapper.

---

## 7. Interaction, Motion & Accessibility

- `prefers-reduced-motion: reduce` disables CSS transitions/animations, skeleton shimmer, typing dot bounce, and switches auto-scroll to instant (`"auto"`).
- `@media (forced-colors: active)` preserves focus outlines, active channel highlights, dialog/menu borders, and switch/radio states.
- Full WCAG 2.2 AA details, automated `axe-core` + contrast test commands, and manual checklist live in [ACCESSIBILITY.md](ACCESSIBILITY.md).

---

## 8. Dev-Only Fixture Routes

All `/dev/*` routes return `404` (`notFound()`) when `NODE_ENV === "production"`:

| Route | Purpose |
| --- | --- |
| `/dev/ui` | Interactive showcase of all `src/components/ui/` primitives |
| `/dev/chat` | `MessageFeed`, `JumpToLatestPill`, `TypingIndicator`, and `MessageComposer` with all edge cases (grouping, day changes, 24-char names, 2000-char collapse, long URL, emoji-only, markdown + code blocks, unclosed fence, `@mentions`, delivery status, `"Seen by"` reader counts, unread divider, edited, deleted tombstone, reactions, quote-replies, mock image attachments + lightbox, `Owner Mod` toggle) + `375px` & connection toggles |
| `/dev/shell` | Sidebars, drawers, `RoomHeader` (owner/member/DM), `ConnectionBanner`, 3 vs. 15 rooms filter, DM fixtures (populated, empty, unread, hidden, online/offline, `NewDmModal` normal/empty/error states), and all modals + `375px` toggle |
| `/dev/states` | Sign-in card, every Auth Error variant, Workspace/Feed/Users skeletons, Error Boundary, 404 Not Found, and interactive system-message collapse + `375px` toggle |

---

## 9. Known UI Gaps

- No light theme yet (CSS variables are structured for a future `[data-theme="light"]` override).
- Private-room member invite/revoke UI is not yet implemented.

---

## 10. Screenshot Checklist

Capture and place under `docs/screenshots/` when updating documentation:

- `signin-desktop.png` (1440px) & `signin-mobile.png` (375px)
- `workspace-desktop.png` (1440px — grouped messages, date separator, code block, emoji-only, typing indicator)
- `workspace-mobile-drawer.png` (375px — left channel drawer open)
- `workspace-mobile-reconnecting.png` (375px — `ConnectionBanner` + disabled composer)
- `modals-create-room.png`, `modals-delete-room.png`, `modals-profile.png` (1440px)
- `empty-room.png` & `auth-error-not-linked.png` (1440px)
- `dm-list-desktop.png` (1440px — Direct messages sidebar section with online/offline dots & unread badge)
- `dm-new-message-modal.png` (1440px — `NewDmModal` search combobox results)
- `dm-header-desktop.png` (1440px — DM workspace with peer header, `"Online"`/`"Offline"`, overflow menu, and right sidebar hidden)
- `dm-empty.png` (1440px — empty DM state `"This is the start of your conversation with …"`)
- `dm-mobile.png` (375px — active DM on mobile with no right-drawer toggle)
