# PulseChat — UI Audit & Redesign Context (`UI.md`)

> **How to use this file:** Paste this document alongside the screenshots listed in Section 11 into a design-planning chat with another AI. Every class name, color, spacing value, state, and limitation below is taken directly from the codebase so the redesign plan can be grounded in what actually exists today.

---

## 1. Overview

**PulseChat** (`nextjs-realtime-chat`) is a real-time, multi-room web chat application backed by Next.js 15 (App Router), Socket.IO, PostgreSQL (Prisma 7), optional Redis, and Auth.js v5 (GitHub + Google OAuth).

**Current visual style:** The app uses a dark-only, high-contrast zinc palette (`bg-zinc-950` canvas, `bg-zinc-900` sidebars and cards) accented with indigo (`indigo-600` / `indigo-500` / `indigo-400`) for primary actions, active rooms, and outgoing message bubbles. Surfaces rely on thin `1px` translucent borders (`border-zinc-800/80`), subtle backdrop blur (`backdrop-blur-md` / `backdrop-blur-xl`), and a single ambient radial glow on auth screens. The chat layout follows a classic three-column Discord/Slack-inspired workspace (left channels sidebar, center message feed + composer, right online users panel) with rounded chat bubbles rather than flat Slack-style message rows.

**UI libraries & styling stack:**
- **Tailwind CSS:** `^4.0.0` via `@tailwindcss/postcss` (`postcss.config.mjs`) and `@import "tailwindcss";` in `src/app/globals.css`. No `tailwind.config.*` file is present.
- **Icon library:** `lucide-react` `^0.469.0` (14 icons used across the app, plus 2 inline SVGs for GitHub & Google in `JoinScreen.tsx`).
- **Component library (Radix, shadcn/ui, Headless UI, etc.):** **Not present.** All UI elements are raw HTML elements styled with inline Tailwind utility classes.
- **Custom fonts (`next/font`, Google Fonts, `@font-face`):** **Not present.** The app relies entirely on the browser/OS default sans-serif font stack inherited from Tailwind v4 Preflight (`ui-sans-serif, system-ui, sans-serif, ...`).
- **Image handling:** `next/image` is used for OAuth profile avatars (`lh3.googleusercontent.com` and `avatars.githubusercontent.com` configured in `next.config.mjs`).

---

## 2. Design Tokens (As They Exist Today)

**Token storage:** **Not present as CSS custom properties or a theme file.** Every color, spacing value, radius, shadow, and border is hardcoded directly inside JSX `className` strings (except custom WebKit scrollbar colors in `src/app/globals.css` and the `AVATAR_COLORS` hex array in `src/components/JoinScreen.tsx`). Dark mode is forced globally via `<html lang="en" className="dark">` in `src/app/layout.tsx`; there is no light mode or theme switcher.

### Colors Actually Used
*(Approximate Tailwind v4 hex values shown for reference alongside exact classes.)*

| Role | Tailwind Class(es) | Approx. Hex / Value | Where Used |
| --- | --- | --- | --- |
| Primary canvas | `bg-zinc-950` | `#09090b` | `body`, `JoinScreen`, `AuthErrorPage`, `ChatWorkspace` root & `<main>`, edit-room inputs |
| Translucent canvas | `bg-zinc-950/80`, `bg-zinc-950/90` | `#09090b` @ 80% / 90% | Room `<header>`, create-room form, profile settings drawer |
| Elevated surface (panels/cards) | `bg-zinc-900`, `bg-zinc-900/80`, `bg-zinc-900/90` | `#18181b` @ 100% / 80% / 90% | Left & right `<aside>`, incoming message bubbles, empty-room icon box, composer box, auth cards, system pills, edit-room form, user footer, mobile online button |
| Interactive surface / buttons | `bg-zinc-800`, `hover:bg-zinc-800`, `hover:bg-zinc-800/70`, `hover:bg-zinc-800/50`, `hover:bg-zinc-700/90` | `#27272a` / `#3f3f46` | OAuth sign-in buttons, icon button hovers, room list hover, room user-count badge, disabled send button |
| Backdrop overlay | `bg-black/60` | `#000000` @ 60% | Mobile drawer scrim (`ChatWorkspace.tsx:370`) |
| Borders | `border-zinc-800`, `border-zinc-800/80`, `border-zinc-800/90`, `border-zinc-700`, `hover:border-zinc-700` | `#27272a` / `#3f3f46` | Sidebar dividers, header/footer borders, cards, inputs, incoming bubbles, OAuth buttons |
| Primary text | `text-zinc-50`, `text-zinc-100`, `text-white` | `#fafafa` / `#f4f4f5` / `#ffffff` | Headings, brand title, message body, outgoing bubble text, primary button labels |
| Secondary text | `text-zinc-200`, `text-zinc-300`, `text-zinc-400` | `#e4e4e7` / `#d4d4d8` / `#a1a1aa` | Sender names, online usernames, inactive channel names, descriptions, icons, system pill text |
| Muted / tertiary text | `text-zinc-500`, `text-zinc-600` | `#71717a` / `#52525b` | `Channels` section header, placeholders, timestamps, `(you)` tag, empty state copy, system pill timestamps, disabled send icon |
| Brand / primary accent | `bg-indigo-600`, `hover:bg-indigo-500`, `bg-indigo-600/20`, `bg-indigo-600/15`, `bg-indigo-500/30`, `text-indigo-400`, `text-indigo-200`, `border-indigo-500/30`, `focus:border-indigo-500`, `focus-within:border-indigo-500/70`, `focus-within:ring-indigo-500/15`, `selection:bg-indigo-500/30` | `#4f46e5` / `#6366f1` / `#818cf8` / `#c7d2fe` | Brand logo box, ambient glow (`JoinScreen`), active room highlight & count pill, outgoing message bubbles, send button, typing indicator text & dots, submit buttons, focus borders, text selection |
| Online / success accent | `bg-emerald-500`, `text-emerald-400`, `text-emerald-500/80` | `#10b981` / `#34d399` | Connected status dot & wifi icon, online users icon, `ShieldCheck` icon on sign-in |
| Warning / notice / reconnecting | `bg-amber-500`, `bg-amber-500/10`, `border-amber-500/30`, `text-amber-400`, `text-amber-300/80`, `text-amber-200`, `text-amber-100/80` | `#f59e0b` / `#fbbf24` / `#fcd34d` / `#fde68a` | Reconnecting dot & wifi-off icon, dismissible notice banner, `/auth/error` warning card |
| Danger / error | `bg-rose-600/10`, `bg-rose-500/10`, `border-rose-500/30`, `text-rose-400`, `text-rose-300`, `hover:text-rose-400` | `#e11d48` / `#f43f5e` / `#fb7185` / `#fda4af` | Error alerts, form validation messages, sign-out & delete-room hover states, `/auth/error` ambient glow |
| Scrollbar thumb (`globals.css`) | `rgba(113, 113, 122, 0.35)` / `hover: rgba(113, 113, 122, 0.6)` | Zinc-500 @ 35% / 60% | WebKit scrollbars (`6px` width/height, `border-radius: 9999px`) |

### Avatar Color Palette (`AVATAR_COLORS` in `src/components/JoinScreen.tsx:7-16`)
Hardcoded array of 8 hex values (used as inline `style={{ backgroundColor: color }}` on initials avatars and the profile color picker):
- `#6366f1` (indigo — default fallback everywhere)
- `#ec4899` (pink)
- `#10b981` (emerald)
- `#f59e0b` (amber)
- `#06b6d4` (cyan)
- `#8b5cf6` (violet)
- `#f43f5e` (rose)
- `#3b82f6` (blue)

### Typography & Type Scale
- **Font family:** Default Tailwind sans stack (`antialiased` on `<body>`). No monospace font is used anywhere.
- **Sizes in use:**
  - `text-xl` (`20px`): App brand title on `JoinScreen` & `AuthErrorPage` (`font-semibold tracking-tight`)
  - `text-base` (`16px`): Empty room heading (`font-semibold`), room header `<h2>` (`font-semibold`, default `16px`)
  - `text-sm` (`14px`): Channel names, message body (`leading-relaxed`), composer textarea, online user names, current user footer name, OAuth buttons, loading text, empty room copy
  - `text-xs` (`12px`): Room description, sender name (`font-medium`), typing indicator, system pill text, form inputs/buttons/errors, notice banner, room count badge, `Load older messages` button, auth footer text
  - `text-[11px]` (arbitrary): `Channels` header (`uppercase tracking-wider font-semibold`), `Profile Settings` header, connection status line, form errors, `(you)` label, online user initials
  - `text-[10px]` (arbitrary): Message timestamps, system pill timestamps
- **Weights in use:** `font-normal` (default), `font-medium`, `font-semibold`, `font-bold` (initials avatars only).

### Spacing, Radius, Shadows & Borders
- **Fixed layout heights/widths:**
  - Top bars (brand header, room header, online users header): `h-14` (`56px`)
  - Left sidebar: `w-64` (`256px`)
  - Right sidebar: `w-60` (`240px`)
  - Typing indicator slot: `h-5` (`20px`)
  - Composer textarea max height: `max-h-32` (`128px`)
  - Auth cards max width: `max-w-md` (`448px`)
  - Message bubble max width: `max-w-[75%] sm:max-w-[65%]`
- **Border radii:** `rounded-md` (create-room `+` button), `rounded-lg` (inputs, room items, icon buttons, brand icon in sidebar), `rounded-xl` (OAuth buttons, send button, auth logo icon, notice banner, inline forms), `rounded-2xl` (auth cards, message bubbles with `rounded-br-sm` / `rounded-bl-sm` tail, composer container, empty-room icon box), `rounded-full` (avatars, status dots, badges, system pills, load-more button, ambient glows).
- **Shadows:** `shadow-2xl` (auth cards), `shadow-lg shadow-indigo-600/20` (`Back to Sign In` button on `/auth/error`), `shadow-sm` (avatars). No shadows on sidebars, drawers, or message bubbles.
- **Borders:** Consistently `1px` (`border`, `border-r`, `border-l`, `border-b`, `border-t`) using `border-zinc-800/80` or `border-zinc-800`.

### Animations & Transitions
- `transition` (all default properties, `150ms`) on buttons, room links, notice dismiss, online user rows, composer focus wrapper.
- `transition-transform duration-200` on left & right mobile drawers (`-translate-x-full` / `translate-x-full` ↔ `translate-x-0`).
- `transition-transform` on avatar color swatches (`scale-110` when selected).
- `animate-bounce` with staggered arbitrary delays (`[animation-delay:0ms]`, `[animation-delay:150ms]`, `[animation-delay:300ms]`) on the 3 typing indicator dots.

---

## 3. Screen Inventory

### 3.1 Session Loading State (`src/app/page.tsx:379-385`)
- **Purpose:** Shown while NextAuth `useSession()` has `status === "loading"`.
- **Layout tree:**
  ```text
  div (full-viewport centered container)
    └─ "Loading session…" (plain text, no spinner)
  ```
- **Key classes:** `min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm`.

### 3.2 Sign-In Screen (`src/app/page.tsx:387-389` → `src/components/JoinScreen.tsx`)
- **Purpose:** Unauthenticated landing view for GitHub and Google OAuth sign-in. *(Note: the legacy free-form username/room onboarding form no longer exists; `JoinScreen.tsx` was replaced by the OAuth sign-in card.)*
- **Layout tree:**
  ```text
  div (min-h-screen centered canvas, relative overflow-hidden)
    ├─ div (decorative ambient indigo radial blur at top center)
    └─ div (auth card: max-w-md, glassmorphic dark card)
         ├─ BrandHeader (icon box + "PulseChat" h1 + subtitle)
         ├─ p (2-sentence intro copy)
         ├─ [conditional] ErrorBanner (rose alert if authError prop is set)
         ├─ ButtonStack (space-y-3)
         │    ├─ Button: "Continue with GitHub" (GitHubIcon + label)
         │    └─ Button: "Continue with Google" (GoogleIcon + label)
         └─ Footer (border-t, ShieldCheck icon + Auth.js database session note)
  ```
- **Key container classes:**
  - Root: `min-h-screen flex items-center justify-center bg-zinc-950 p-4 relative overflow-hidden`
  - Ambient glow: `pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-[36rem] rounded-full bg-indigo-600/15 blur-3xl`
  - Card: `w-full max-w-md rounded-2xl border border-zinc-800/80 bg-zinc-900/80 backdrop-blur-xl p-7 shadow-2xl relative z-10`

### 3.3 Main Chat Workspace (`src/app/page.tsx:391-416` → `src/components/ChatWorkspace.tsx`)
- **Purpose:** Authenticated real-time multi-room chat workspace.
- **Layout tree:**
  ```text
  div (h-screen flex bg-zinc-950 text-zinc-100 overflow-hidden)
    ├─ [conditional] MobileOverlay (fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden)
    ├─ LeftSidebar <aside> (w-64, fixed drawer <lg, static >=lg)
    │    ├─ BrandHeader (h-14: icon + "PulseChat" + mobile Close X button)
    │    ├─ ChannelsScrollArea (flex-1 overflow-y-auto)
    │    │    ├─ SectionHeader ("Channels" + Create "+" button)
    │    │    ├─ [conditional] CreateRoomForm (name, description, isPrivate checkbox, error, Cancel/Create)
    │    │    └─ <nav> RoomList (button per room: Hash/Lock icon, name, userCount pill)
    │    ├─ CurrentUserFooter (avatar + status dot, username, Connected/Reconnecting line, Settings & SignOut buttons)
    │    └─ [conditional] ProfileSettingsForm (display name input, 8 color swatches, error, Cancel/Save)
    ├─ MainChatPanel <main> (flex-1 flex flex-col min-w-0)
    │    ├─ RoomHeader <header> (h-14: mobile Menu button, Hash + room name + description, owner Edit/Delete buttons, <xl Online Users toggle button)
    │    ├─ [conditional] EditRoomForm (name, description, isPrivate checkbox, error, Cancel/Save changes)
    │    ├─ [conditional] NoticeBanner (role="status", amber alert + dismiss X button)
    │    ├─ MessagesFeed (flex-1 overflow-y-auto px-4 py-5 space-y-3)
    │    │    ├─ [conditional] LoadOlderMessagesButton
    │    │    ├─ EmptyRoomState OR MessageList (SystemPill | MessageBubbleRow)
    │    │    └─ ScrollAnchorRef
    │    └─ ComposerArea (shrink-0 px-4 pb-4 pt-2)
    │         ├─ TypingIndicatorSlot (h-5: 3 bouncing dots + typingText)
    │         └─ ComposerBox (textarea + Send button)
    └─ RightSidebar <aside> (w-60, fixed drawer <xl, static >=xl)
         ├─ OnlineHeader (h-14: Users icon + "Online — N" + <xl Close X button)
         └─ OnlineUsersList (flex-1 overflow-y-auto: avatar + green dot + username + "(you)")
  ```

### 3.4 Auth Error Page (`src/app/auth/error/page.tsx` — route `/auth/error`)
- **Purpose:** Custom Auth.js error route handling `OAuthAccountNotLinked`, `AccessDenied`, `OAuthCallbackError`, `Configuration`, and generic fallback errors.
- **Layout tree:**
  ```text
  div (min-h-screen centered canvas, relative overflow-hidden)
    ├─ div (decorative ambient rose radial blur at top center)
    └─ div (card: max-w-md, same glassmorphic card as JoinScreen)
         ├─ BrandHeader (icon + "PulseChat" + "Authentication error")
         ├─ WarningBox (amber border/bg, AlertTriangle icon + error title + description)
         └─ Link "/" ("Back to Sign In", indigo primary button with ArrowLeft icon)
  ```
- **Key classes:** Root `min-h-screen flex items-center justify-center bg-zinc-950 p-4 relative overflow-hidden`; Warning box `rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 mb-6`.

### 3.5 Not Found / Error Boundaries
- Custom `not-found.tsx`, `error.tsx`, `loading.tsx`: **Not present** (uses Next.js built-in default `/_not-found`).

---

## 4. Component Inventory

| Name | File | Props | Responsibility | States Handled | Reused? |
| --- | --- | --- | --- | --- | --- |
| `RootLayout` | `src/app/layout.tsx` | `children: ReactNode` | HTML dark class, body colors/selection, wraps `<Providers>` | None | Root layout |
| `Providers` | `src/components/Providers.tsx` | `children: ReactNode` | Client `SessionProvider` wrapper for NextAuth | None | Once (in `layout.tsx`) |
| `HomePage` | `src/app/page.tsx` | None | Session gating, Socket.IO lifecycle & listeners, room/profile/history handlers | Loading session, unauthenticated (`JoinScreen`), authenticated (`ChatWorkspace`), auth error, notice banner, loading history | Route `/` |
| `JoinScreen` | `src/components/JoinScreen.tsx` | `error?: string \| null` | GitHub & Google OAuth sign-in card | Error alert, loading/disabled per provider (`Redirecting to …`), hover | Once (in `page.tsx`) |
| `GitHubIcon` / `GoogleIcon` | `src/components/JoinScreen.tsx` (internal) | None | Inline 16px SVG brand logos | None | Internal only |
| `ChatWorkspace` | `src/components/ChatWorkspace.tsx` | 25 props (`currentUserId`, `username`, `avatarColor`, `avatarImage`, `socketId`, `connected`, `currentRoomId`, `rooms`, `messages`, `hasMoreHistory`, `loadingMoreHistory`, `onlineUsers`, `typingUsers`, `notice`, callbacks) | Entire 3-column chat UI, drawers, inline room create/edit, inline profile edit, infinite scroll, composer | Empty room, loading older messages, connected/reconnecting, active room, hover, focus/focus-within, disabled send/save, typing, notice banner, form errors, drawers open/closed | Once (in `page.tsx`) |
| `UserAvatar` | `src/components/ChatWorkspace.tsx` (internal) | `name`, `color`, `image?`, `size?`, `textClass?` | Renders `next/image` circular avatar or colored initials fallback | Image present vs. initials fallback | Reused 3× inside `ChatWorkspace` (footer, messages, online users) |
| `AuthErrorPage` | `src/app/auth/error/page.tsx` | `searchParams: Promise<{ error?: string }>` | Displays friendly Auth.js error card (`OAuthAccountNotLinked`, etc.) | Known error codes vs. generic fallback | Route `/auth/error` |

---

## 5. Chat Workspace Deep Dive (`src/components/ChatWorkspace.tsx`)

- **Channels sidebar (`w-64`, `bg-zinc-900`):**
  - Top `h-14` brand bar with indigo-tinted `MessageSquare` badge and `PulseChat` title.
  - Scrollable list with `CHANNELS` micro-header (`text-[11px] uppercase`) and `+` toggle button.
  - Each room button shows `<Lock>` (private) or `<Hash>` (public), truncated room name, and a pill showing `room.userCount` when `> 0`. Active room uses `bg-indigo-600/20 text-indigo-200 font-medium`.
  - Bottom user footer shows 32px `UserAvatar` with a `10px` (`h-2.5 w-2.5`) status dot (`bg-emerald-500` or `bg-amber-500`), truncated username, `Connected` / `Reconnecting…` status line, Settings gear button, and Sign-out button. Clicking Settings expands an inline form **below the footer** inside the `<aside>`.
- **Message bubbles:**
  - **Own vs. other:** Own messages (`isMe`) use `flex-row-reverse`, `items-end`, `bg-indigo-600 text-white rounded-2xl rounded-br-sm`, and label `"You"`. Other messages use `flex-row`, `items-start`, `bg-zinc-900 border border-zinc-800/90 text-zinc-100 rounded-2xl rounded-bl-sm`, and label `msg.sender`. Max width is `max-w-[75%] sm:max-w-[65%]`.
  - **System pills:** Centered (`flex justify-center py-1`), `rounded-full bg-zinc-900/90 border border-zinc-800/80 px-3 py-1 text-xs text-zinc-400`, with a `text-[10px] text-zinc-600` timestamp.
  - **Grouping of consecutive messages:** **Not present.** Every single message renders its own avatar, sender label, and timestamp even when the same user sends multiple messages in a row.
  - **Date dividers (e.g. "Today", "Yesterday"):** **Not present.**
  - **Timestamps:** Local `HH:MM` via `toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })` in `text-[10px] text-zinc-500` (or `text-zinc-600` on system pills). No full date or hover tooltip.
  - **Avatars:** `32px` circle aligned to the bottom of the message (`items-end`). Renders `next/image` if `msg.avatarImage` exists, else initials on `msg.avatarColor || "#6366f1"`.
  - **Plain-text rendering:** Rendered via `{msg.content}` with `whitespace-pre-wrap break-words` (no Markdown, no linkify, no `dangerouslySetInnerHTML`).
- **Composer (`px-4 pb-4 pt-2`):**
  - Rounded container (`rounded-2xl border border-zinc-800 bg-zinc-900/90 p-2`) with `focus-within:border-indigo-500/70 focus-within:ring-2 focus-within:ring-indigo-500/15`.
  - `<textarea rows={1} maxLength={2000} className="... resize-none ... max-h-32" />` + `36px` square indigo `Send` button (`h-9 w-9 rounded-xl`).
  - No character counter, no emoji picker, no attachment button, no auto-resize script.
- **Typing indicator:**
  - Fixed `h-5 mb-1` slot directly above the composer so layout doesn't jump.
  - Shows 3 `6px` (`h-1.5 w-1.5`) `bg-indigo-400` dots with staggered `animate-bounce` + text (`"X is typing…"`, `"X and Y are typing…"`, or `"X and N others are typing…"`).
- **Online users panel (`w-60`, `bg-zinc-900`):**
  - `h-14` header (`Users` emerald icon + `"Online — N"`).
  - Scrollable list of `28px` avatars with `bg-emerald-500` dot + truncated username + `"(you)"` suffix in `text-[11px] text-zinc-500`. No empty state, no search, no role/owner badge.
- **Unread badges, mentions, reactions, threads, message edit/delete, read receipts:** **Not present.**
- **Room creation & editing UI:**
  - **Create:** Inline card inside the left sidebar (`bg-zinc-950/90 rounded-xl p-2.5`) with name input (`maxLength={24}`), optional description (`maxLength={80}`), `"Private room (members only)"` checkbox, inline error text, Cancel/Create buttons.
  - **Edit/Delete (room owner only):** `Pencil` and `Trash2` icon buttons appear in the room `<header>`. Clicking `Pencil` opens an inline card below the header (`grid-cols-1 sm:grid-cols-2` inputs + private checkbox + Save changes). Clicking `Trash2` deletes immediately without confirmation.
- **Message history loading (infinite scroll):**
  - Triggered automatically when `feed.scrollTop < 80` (`handleFeedScroll`) OR manually via the `"Load older messages"` / `"Loading older messages…"` pill button at the top of the feed when `hasMoreHistory` is `true`.
  - Preserves scroll position via `useLayoutEffect` comparing `feed.scrollHeight - snapshot.scrollHeight`.
- **Connection / reconnecting state UI:**
  - Left sidebar footer: status dot switches from `bg-emerald-500` to `bg-amber-500`; status text switches from `Wifi Connected` to `WifiOff Reconnecting…`.
  - Composer: textarea becomes `disabled={!connected}` with placeholder `"Reconnecting to server…"`; Send button becomes `disabled` (`bg-zinc-800 text-zinc-600`).
  - No top-level offline banner (only the sidebar footer, which is hidden inside the drawer on `< lg` mobile viewports!).

---

## 6. Responsive Behavior

**Breakpoints used in the codebase:**
- `sm` (`640px`):
  - Message bubble max-width narrows from `max-w-[75%]` to `sm:max-w-[65%]`.
  - Edit-room form switches from `grid-cols-1` to `sm:grid-cols-2`.
- `lg` (`1024px`):
  - Left channels sidebar switches from fixed slide-over drawer (`-translate-x-full` / `translate-x-0`) to `lg:static lg:translate-x-0`.
  - Mobile hamburger (`Menu`) button and left drawer close (`X`) button hide (`lg:hidden`).
  - Mobile backdrop overlay hides (`lg:hidden`).
- `xl` (`1280px`):
  - Right online users sidebar switches from fixed slide-over drawer (`translate-x-full` / `translate-x-0`) to `xl:static xl:translate-x-0`.
  - Room header online-count toggle button and right drawer close (`X`) button hide (`xl:hidden`).

**Issues visible in the code for mobile (~375px) & tablet (1024px–1279px):**
1. **Tablet overlay bug (`1024px`–`1279px`):** The backdrop scrim (`ChatWorkspace.tsx:370`) has `lg:hidden`, while the right Online Users drawer stays a fixed overlay until `xl:static`. Between `1024px` and `1279px`, opening the Online Users drawer shows no scrim and cannot be dismissed by clicking outside.
2. **Mobile viewport height (`h-screen`):** Root uses `h-screen` (`100vh`) instead of `h-dvh`, which on mobile Safari/Chrome (~375px) can push the composer partially below the dynamic browser toolbar.
3. **Hidden connection status on mobile:** Because the `Connected` / `Reconnecting…` indicator lives only in the left sidebar footer, mobile users (`< 1024px`) only discover a disconnect via the disabled composer placeholder.
4. **Long header crowding at `375px`:** When the user owns a room on mobile, the header holds Hamburger + Room Name + Edit + Delete + Online Users badge in `375px`, leaving very narrow space for the room name/description.
5. **Profile settings form inside `h-screen` drawer:** Opening the inline Profile Settings form at the bottom of the left drawer shrinks the scrollable channels area and on short mobile viewports can feel cramped.

---

## 7. Interaction & Motion

- **Hover states:** Subtle background lifts (`hover:bg-zinc-800`, `hover:bg-zinc-800/70`, `hover:bg-zinc-700/90`, `hover:bg-indigo-500`) and text brightening (`hover:text-zinc-100`, `hover:text-zinc-200`, `hover:text-rose-400` on destructive icons).
- **Focus states:**
  - Composer container: `focus-within:border-indigo-500/70 focus-within:ring-2 focus-within:ring-indigo-500/15`.
  - Text inputs (create/edit room, profile): `focus:border-indigo-500 focus:outline-none` (no focus ring).
  - Checkboxes: `focus:ring-indigo-500`.
  - Buttons and links: **no explicit `focus-visible:` styles** (relies on browser default outline).
- **Active states:** **Not present** (no `active:scale-*` or pressed states).
- **Transitions & animations:** `transition` (150ms) on interactive elements, `transition-transform duration-200` on drawers, `animate-bounce` on typing dots.
- **Scroll behavior:**
  - New message appended → `messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })` (note: fires even if the user has scrolled up reading older messages, unless prepending history!).
  - Typing indicator appears → smooth scrolls to bottom only if within `120px` of bottom.
  - Prepending older history → instant `feed.scrollTop = snapshot.scrollTop + heightDelta` in `useLayoutEffect`.
- **Keyboard shortcuts:**
  - `Enter` in composer sends message; `Shift+Enter` inserts newline.
  - **Not present:** `Escape` to close drawers/forms, `Cmd/Ctrl+K` quick room switcher, arrow-key channel navigation.

---

## 8. Accessibility Audit (From Code)

- **Semantic elements:** Uses `<aside>`, `<main>`, `<header>`, `<nav>`, `<form>`, `<button type="button|submit">`, `<h1>`, `<h2>`, `<h3>`, `<label>`, and `role="status"` on the notice banner.
  - Gaps: Messages feed lacks `role="log"` / `aria-live="polite"`; typing indicator lacks `aria-live="polite"`; left & right `<aside>` landmarks lack `aria-label` to distinguish them; drawers lack `role="dialog"` / `aria-modal="true"`.
- **ARIA labels:**
  - Present on: `Close rooms menu`, `Open channels`, `Dismiss notice`, `Send message`, `Close online users`, `Select color ${color}`.
  - **Missing `aria-label`** on icon-only buttons: Create room (`+`, `title` only), Edit profile (`Settings`, `title` only), Sign out (`LogOut`, `title` only), Edit room (`Pencil`, `title` only), Delete room (`Trash2`, `title` only), Edit-room close (`X`, neither `title` nor `aria-label`), Online users toggle button (only icon + number, no screen-reader context like `"Toggle online users"`).
- **Focus rings & keyboard navigation:**
  - Inputs strip default outline (`focus:outline-none`) with only a `1px` `border-indigo-500` change.
  - No focus trap in mobile drawers; opening a drawer does not move focus into it, and `Escape` does not close drawers or inline forms.
  - Room list items lack `aria-current="page"` for the active channel.
- **Color contrast (approximate WCAG 2.1 ratios):**
  - `text-zinc-100` (`#f4f4f5`) on `bg-zinc-950` (`#09090b`): **~18.4:1** (Pass AAA)
  - `text-zinc-100` (`#f4f4f5`) on `bg-zinc-900` (`#18181b`): **~16.1:1** (Pass AAA)
  - `text-white` (`#ffffff`) on `bg-indigo-600` (`#4f46e5`): **~6.3:1** (Pass AA)
  - `text-zinc-400` (`#a1a1aa`) on `bg-zinc-900` (`#18181b`): **~6.7:1** (Pass AA)
  - `text-indigo-400` (`#818cf8`) on `bg-zinc-950` (`#09090b`): **~6.4:1** (Pass AA)
  - `text-zinc-500` (`#71717a`) on `bg-zinc-950` (`#09090b`): **~4.3:1** (**Fails WCAG AA 4.5:1** — used on timestamps `text-[10px]`, empty-room body, composer placeholder)
  - `text-zinc-500` (`#71717a`) on `bg-zinc-900` (`#18181b`): **~3.8:1** (**Fails WCAG AA 4.5:1** — used on `Channels` label, `(you)` tag, inactive channel icons)
  - `text-zinc-600` (`#52525b`) on `bg-zinc-900` (`#18181b`): **~2.4:1** (**Fails WCAG AA** — used on system pill timestamps)
  - `disabled:text-zinc-600` on `disabled:bg-zinc-800`: **~1.8:1** (disabled controls are exempt from WCAG AA, though very dim)
- **Reduced motion (`prefers-reduced-motion`):** **Not present.** `animate-bounce`, drawer transitions, and `scrollIntoView({ behavior: "smooth" })` do not respect `motion-reduce:`.
- **Image alt text:** `UserAvatar` sets `alt={name}` on `next/image`; inline SVGs (`GitHubIcon`, `GoogleIcon`) correctly set `aria-hidden="true"`.

---

## 9. UI Problems & Inconsistencies Found in Code

1. **Monolithic component:** `src/components/ChatWorkspace.tsx` is **987 lines** with 19 `useState` hooks, 6 `useRef` hooks, and 7 distinct UI regions (left sidebar, create-room form, profile form, room header, edit-room form, message feed, composer, right sidebar) all in one file.
2. **Duplicated utility strings:** Repeated input styles (`rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 ...`), icon button styles (`p-1.5 rounded-lg text-zinc-400 hover:... transition cursor-pointer`), and auth card shells (`JoinScreen.tsx` and `auth/error/page.tsx`) are copy-pasted instead of shared primitives.
3. **Private room icon mismatch:** Sidebar shows `<Lock>` for private rooms (`ChatWorkspace.tsx:493-497`), but the room header (`ChatWorkspace.tsx:655`) and empty room state (`ChatWorkspace.tsx:818, 821`) always hardcode `<Hash>` and `#`.
4. **Own-message attribution bug on history reload (`ChatWorkspace.tsx:843-845`):** `isMe` checks `msg.senderId === socketId || (!msg.senderId && msg.sender === username)` instead of `msg.userId === currentUserId`. Historical messages from DB don't have `senderId`, so two users with the same display name (or a user who renamed themselves) will see misaligned bubbles.
5. **No confirmation on destructive room delete:** Clicking `Trash2` immediately emits `delete_room` (`ChatWorkspace.tsx:334-340`), and if deletion fails while `editingRoom` is closed, `setEditRoomError(err)` is never visible to the user!
6. **Non-expanding 1-row composer textarea:** `rows={1}` with `resize-none` and `max-h-32` never grows vertically when pressing `Shift+Enter` for multiline messages.
7. **Auto-scroll interrupts reading:** Any new incoming message triggers `scrollIntoView({ behavior: "smooth" })` even if the user scrolled up to read older history (unlike the typing indicator effect, which checks `< 120px` from bottom).
8. **Tablet backdrop mismatch (`lg:hidden` vs `xl:static`):** Opening Online Users at `1024px`–`1279px` has no backdrop scrim.
9. **Magic numbers:** `1500` ms typing timeout, `80` px top scroll trigger, `120` px bottom proximity threshold, `100` ms socket reconnect delay after profile save, `24`/`80`/`2000` char limits duplicated between JSX `maxLength` and Zod schemas.
10. **Edge cases at scale:**
    - **Long messages (up to 2000 chars):** `break-words` handles normal words, but very long unbroken strings/URLs can still overflow without `break-all` or `overflow-wrap: anywhere`; tall bubbles push adjacent messages off-screen with no collapse/expand.
    - **Many rooms / many online users:** No search/filter in either sidebar; online users list has no virtualization or cap.
    - **Profile avatar vs. color picker confusion:** For OAuth users with a GitHub/Google profile photo, changing `avatarColor` in Profile Settings has **no visible effect** because `UserAvatar` always prioritizes `image` over `color`.
    - **Missing error/loading states:** Session loading is unstyled plain text; no skeleton loaders while switching rooms or fetching initial history; no failed-send / optimistic message retry state.

---

## 10. Redesign Hooks (Options to Explore — Not Decisions)

### (a) Visual Polish
- Define semantic CSS custom properties (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--text-muted`, `--accent`, etc.) in `globals.css` (Tailwind v4 `@theme`) and optionally support light/dark themes.
- Add a deliberate typography pairing via `next/font` (e.g. sans + mono for timestamps/channel slugs) and raise muted text contrast (`zinc-500`/`zinc-600` → `zinc-400`+) to meet WCAG AA.
- Introduce message grouping (consecutive messages from the same sender within N minutes share one avatar/header) and date separator dividers (`Today`, `Yesterday`, `Nov 29`).
- Refine auth screens (`JoinScreen`, `/auth/error`) with a shared layout shell and consistent brand mark.
- Clarify avatar behavior in Profile Settings (let OAuth users toggle between photo vs. colored initials, or hide the color picker when a photo is active).

### (b) Layout & UX
- Replace `h-screen` with `h-dvh` for mobile browsers; fix the `lg`/`xl` drawer backdrop mismatch.
- Move Create Room, Edit Room, Delete Room (with confirmation dialog), and Profile Settings into proper accessible modals/popovers instead of inline forms crammed into sidebars.
- Add auto-growing composer textarea, character count indicator near 2000 chars, and a "Jump to latest" pill when scrolled up (stop force-scrolling on incoming messages when user is reading history).
- Surface connection/reconnecting status in the main header or a slim top banner so mobile users can see it without opening the left drawer.
- Fix `<Lock>` vs `<Hash>` consistency in the room header and empty state, and add `Escape` key + focus management for drawers/modals.

### (c) Component Structure
- Split `ChatWorkspace.tsx` (987 lines) into focused components: `ChannelSidebar`, `CreateRoomModal`, `RoomHeader`, `EditRoomModal`, `MessageFeed`, `MessageItem`, `MessageComposer`, `TypingIndicator`, `OnlineUsersSidebar`, `ProfileModal`, and shared UI primitives (`Button`, `Input`, `Modal`, `Avatar`, `Badge`).
- Fix `isMe` to compare `msg.userId === currentUserId` before falling back to `socketId`.
- Add `loading.tsx`, `not-found.tsx`, and `error.tsx` route states + message-list skeletons on room switch.

### (d) Missing Features That Affect the UI
- Private room member invite / management UI (backing `Membership` table already exists).
- Unread message count badges per channel (`Membership.lastReadAt` already exists in schema) and `@mention` highlighting.
- Message actions on hover: copy, edit, delete, emoji reactions, threaded replies.
- Markdown / code-block / clickable link rendering (with safe sanitization) and file/image uploads.
- Direct messages (DMs) section in the left sidebar and a `Cmd/Ctrl+K` quick channel/message search modal.

---

## 11. Screenshot Checklist (Take Manually)

Take these screenshots and paste them alongside this `UI.md` into your redesign chat:

- `01-signin-desktop.png` — **1440px** — Signed out on `/` showing the GitHub & Google sign-in card.
- `02-signin-mobile.png` — **375px** — Signed out on `/` at mobile width.
- `03-chat-desktop-full.png` — **1440px** — Signed in on `#general` with left channels sidebar, 6–10 messages (mix of own + other user), and right online users panel all visible.
- `04-chat-mobile.png` — **375px** — Signed in on `#general` at mobile width with both drawers closed.
- `05-mobile-channels-drawer.png` — **375px** — Tap the top-left hamburger icon on mobile to open the left channels drawer + backdrop scrim.
- `06-mobile-users-drawer.png` — **375px** — Tap the top-right online users count button on mobile to open the right online users drawer.
- `07-chat-empty-room.png` — **1440px** — Create or switch to a brand-new room with zero messages to capture the empty-room welcome state.
- `08-typing-indicator.png` — **1440px** — Open a second account in an incognito window and start typing in the same room so the bouncing dots + `"<name> is typing…"` appear above the composer.
- `09-create-room-form.png` — **1440px** — Click the `+` button next to `CHANNELS` in the left sidebar to show the inline create-room form (with private-room checkbox).
- `10-long-messages-and-names.png` — **1440px** — Send a multi-paragraph / ~500+ character message and a long unbroken string from a user with a 24-character display name to inspect wrapping and truncation.
- `11-system-messages.png` — **1440px** — Have a second user join and leave the room to capture centered system join/leave pills between chat bubbles.
- `12-reconnecting-state.png` — **1440px** — Stop the local dev server (or throttle network to Offline in DevTools) while in chat to capture the amber `Reconnecting…` status and disabled composer.
- `13-error-state.png` — **1440px** — Visit `/auth/error?error=OAuthAccountNotLinked` directly to capture the custom OAuth account-linking error page.
- `14-edit-room-form.png` — **1440px** — In a room you own, click the `Pencil` icon in the room header to capture the inline edit-room form + owner `Pencil`/`Trash2` icons.
- `15-profile-settings-form.png` — **1440px** — Click the `Settings` gear icon in the bottom-left user footer to capture the inline profile name + 8-color swatch form.
- `16-load-older-messages.png` — **1440px** — In a room with >50 messages, scroll near the top to capture the `"Load older messages"` pill button.
- `17-notice-banner-rate-limit.png` — **1440px** — Rapidly send >10 messages within 10s (or delete a room from another tab) to capture the dismissible amber notice banner below the room header.
- `18-tablet-users-drawer-bug.png` — **1100px** — Open the right Online Users drawer between `1024px` and `1279px` to document the missing backdrop overlay between `lg` and `xl`.
