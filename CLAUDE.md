# PulseChat (`nextjs-realtime-chat`) — Project Context

> Last verified against commit `27e1101` (plus uncommitted UI-7 accessibility pass in working tree).

---

## 1. Overview & Maturity

**PulseChat** is a real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL (Neon) + Prisma 7**, **Auth.js v5 (GitHub + Google OAuth)**, optional **Redis** (`ioredis` + `@socket.io/redis-adapter`), **TypeScript**, and **Tailwind CSS v4**.

- **Production-ready now:** Core multi-room real-time messaging, PostgreSQL persistence with cursor-based history pagination (50 messages/page), GitHub & Google OAuth with database-backed sessions, private rooms (owner access + membership check), owner-only room edit/delete, profile settings (`name`, `avatarColor`, `avatarMode`), Socket.IO Zod validation & per-socket rate limiting, CORS allowlist & HTTP security headers, optional Redis adapter/presence/rate-limiting, `/healthz` & `/readyz` probes, Docker multi-stage build, Render deployment, and the redesigned WCAG 2.2 AA UI (UI-0 through UI-7).
- **Not yet implemented:** Step 8 product features (unread counts & `@mentions`, message edit/delete/reactions/replies, rich markdown beyond fenced/inline code, file/image uploads, DMs, full-text search, private-room invite UI, read receipts / "seen" status, moderation, and E2E tests).

---

## 2. Tech Stack (Installed Versions)

| Layer | Package / Tool | Version (`package.json`) |
| --- | --- | --- |
| Framework | `next` (App Router) | `^15.1.0` |
| UI Runtime | `react`, `react-dom` | `^19.0.0` |
| Real-time | `socket.io`, `socket.io-client` | `^4.8.1` |
| Redis Scaling | `ioredis`, `@socket.io/redis-adapter` | `^5.11.1`, `^8.3.0` |
| Database & ORM | `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg` | `^7.10.1`, `^8.23.1` |
| Auth | `next-auth`, `@auth/prisma-adapter` | `5.0.0-beta.32`, `^2.11.3` |
| Validation & Rate Limit | `zod`, `rate-limiter-flexible` | `^3.25.76`, `^7.4.0` |
| Styling & Icons | `tailwindcss`, `@tailwindcss/postcss`, `clsx`, `tailwind-merge`, `lucide-react` | `^4.0.0`, `^2.1.1`, `^3.7.1`, `^0.469.0` |
| Language & Runtime | `typescript`, `tsx`, `dotenv` | `^5.7.0`, `^4.23.15`, `^16.6.1` |
| Linting & Formatting | `eslint`, `eslint-config-next`, `prettier` | `^9.39.5`, `^15.1.0`, `^3.10.1` |
| Testing & A11y | `vitest`, `@testing-library/react`, `jsdom`, `axe-core`, `vitest-axe` | `^3.2.7`, `^16.3.3`, `^26.1.0`, installed devDeps |

---

## 3. Scripts (`package.json`)

| Command | Action |
| --- | --- |
| `npm run dev` | Starts custom Next.js + Socket.IO server via `tsx src/server/index.ts` |
| `npm run build` | Runs `next build && npm run build:server` |
| `npm run build:server` | Compiles `src/server/` to `dist/` via `tsc -p tsconfig.server.json` |
| `npm start` | Runs `node dist/server/index.js --prod` |
| `npm run lint` | Runs `next lint` (ESLint 9 flat config via `eslint.config.mjs`) |
| `npx tsc --noEmit` | Strict TypeScript typecheck across app, server, and tests |
| `npm test` | Runs `vitest run` (all 15 test suites, 116 tests) |
| `npm run db:generate` | Runs `prisma generate` (also wired in `postinstall`) |
| `npm run db:seed` | Runs `prisma db seed` (`tsx prisma/seed.ts`) |
| `npx prisma migrate deploy` | Applies pending SQL migrations using `DIRECT_URL` (via `prisma.config.ts`) |

---

## 4. Environment Variables

Every variable below is read by the app, Prisma, or Auth.js v5 (matches `.env.example`):

| Variable | Required | Where Used | Placeholder | Dev vs. Production Notes |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Optional | `src/server/index.ts`, `next.config.mjs`, `src/app/dev/*/page.tsx` | `development` / `production` | `/dev/*` routes return 404 when `production`; CSP omits `'unsafe-eval'` in `production`. |
| `HOSTNAME` | Optional | `src/server/index.ts` | `localhost` / `0.0.0.0` | Defaults to `localhost` in dev, `0.0.0.0` in prod (and in `Dockerfile`). |
| `PORT` | Optional | `src/server/index.ts` | `3000` | Defaults to `3000`. Render injects `PORT` automatically. |
| `NEXT_PUBLIC_APP_URL` | Recommended | `src/app/layout.tsx` | `https://your-app.onrender.com` | Used as `metadataBase` for Open Graph / Twitter cards. Defaults to `http://localhost:3000`. |
| `ALLOWED_ORIGINS` | **Required in prod** | `src/server/socket.ts`, `src/server/cors.ts` | `https://your-app.onrender.com` | Comma-separated Socket.IO CORS origins. Dev defaults to `localhost:3000` & `127.0.0.1:3000`; **fails closed (`false`) in prod if unset**. |
| `DATABASE_URL` | **Required in prod** | `src/server/db.ts`, `src/server/index.ts` | `postgresql://user:pass@ep-pooler.../neondb?sslmode=require` | Neon pooled URL for runtime queries. If unset locally, falls back to `InMemoryChatStateStore` and socket auth fails closed. |
| `DIRECT_URL` | Required for migrations | `prisma.config.ts` | `postgresql://user:pass@ep-direct.../neondb?sslmode=require` | Neon direct (unpooled) URL for `prisma migrate deploy`. Falls back to `DATABASE_URL` if unset. |
| `DATABASE_URL_TEST` | Optional | `tests/prisma-store.test.ts` | `postgresql://user:pass@ep-test.../neondb?sslmode=require` | Separate Neon branch for DB integration tests; test skips when unset. |
| `AUTH_SECRET` | **Required** | Auth.js v5 (`src/auth.ts`) | `replace-with-random-secret` | Session signing/encryption secret (`npx auth secret`). |
| `AUTH_TRUST_HOST` | **Required in prod** | Auth.js v5 | `true` | Needed behind reverse proxies (Render, Fly.io, Railway). |
| `AUTH_URL` | Recommended in prod | Auth.js v5 | `https://your-app.onrender.com` | Canonical auth origin for OAuth callbacks. |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | **Required** | Auth.js v5 (`GitHub` provider) | `your-github-client-id` / `secret` | GitHub OAuth App credentials. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | **Required** | Auth.js v5 (`Google` provider) | `your-google-client-id` / `secret` | Google OAuth 2.0 Web Client credentials. |
| `REDIS_URL` | Optional | `src/server/index.ts`, `src/server/redis.ts` | `redis://localhost:6379` | Enables `@socket.io/redis-adapter`, `RedisPresenceStore`, and `RedisChatRateLimiter`. Falls back to in-memory when unset. |

---

## 5. Architecture & File Map

```text
├── Dockerfile                      # Multi-stage node:22-alpine (non-root user `app`, /healthz HEALTHCHECK)
├── .github/workflows/ci.yml        # CI: npm ci, tsc --noEmit, lint, test, build, docker build
├── prisma.config.ts                # Prisma 7 CLI config (DIRECT_URL, tsx prisma/seed.ts)
├── prisma/
│   ├── schema.prisma               # AvatarMode enum + User, Account, Session, VerificationToken, Room, Membership, Message
│   ├── seed.ts                     # Idempotent seed for general, tech, design, random
│   └── migrations/
│       ├── 20261129000000_init/
│       ├── 20261129000100_add_user_last_room/
│       └── 20261129000200_add_user_avatar_mode/
├── src/
│   ├── auth.ts                     # Lazy Auth.js v5 config (PrismaAdapter, database sessions, GitHub + Google)
│   ├── types/
│   │   ├── chat.ts                 # Shared TS types & Socket.IO event maps (source of truth)
│   │   ├── constants.ts            # Shared limits, scroll/grouping/typing thresholds
│   │   └── schemas.ts              # Shared Zod schemas for socket payloads & profile updates
│   ├── lib/
│   │   ├── socket.ts               # Singleton typed socket.io-client (/api/socketio, withCredentials: true)
│   │   ├── chatActions.ts          # rejoinOnReconnect & switchRoomWithAck helpers
│   │   ├── chatUiHelpers.ts        # isOwnMessage (userId + socketId fallback), scroll helpers
│   │   ├── messageGrouping.ts      # groupMessages, groupTransformedMessages, date/time formatters
│   │   ├── messageContent.ts       # isEmojiOnlyMessage, parseMessageContent (fenced/inline code)
│   │   ├── systemMessages.ts       # Client-side system-message noise reduction transform
│   │   ├── roomSlug.ts             # Shared slugifyRoomName (client + server)
│   │   ├── authErrors.ts           # Auth.js error code → friendly title/description mapper
│   │   └── cn.ts                   # clsx + tailwind-merge helper
│   ├── hooks/
│   │   ├── useMessageScroll.ts     # Bottom-proximity auto-scroll, prepend scroll restoration, unreadBelowCount
│   │   ├── useTypingEmitter.ts     # Debounced typing_start / typing_stop
│   │   ├── useDrawers.ts           # Left/right drawer state, room-switch & Escape cleanup
│   │   └── useRoomActions.ts       # Room switch/create/edit/delete socket actions
│   ├── server/
│   │   ├── index.ts                # HTTP server (/healthz, /readyz, Next handler), Redis/Prisma wiring, shutdown
│   │   ├── socket.ts               # Typed Socket.IO server, io.use() auth, Zod, rate limits, pagination
│   │   ├── auth.ts                 # Cookie parser & Prisma session verifier for Socket.IO handshake
│   │   ├── cors.ts                 # ALLOWED_ORIGINS parser (fails closed in prod)
│   │   ├── db.ts                   # Singleton PrismaClient with @prisma/adapter-pg
│   │   ├── state.ts                # ChatStateStore interface + InMemoryChatStateStore
│   │   ├── prismaState.ts          # PrismaChatStateStore
│   │   ├── presence.ts             # ChatPresenceStore + InMemoryPresenceStore + RedisPresenceStore
│   │   ├── rateLimiter.ts          # ChatRateLimiter + InMemoryChatRateLimiter + RedisChatRateLimiter
│   │   ├── redis.ts                # ioredis client/pub/sub + @socket.io/redis-adapter
│   │   └── readiness.ts            # /readyz probe helper (3s timeout per dependency)
│   ├── app/
│   │   ├── layout.tsx              # Inter + JetBrains Mono fonts, dark theme, viewport, OG/Twitter metadata
│   │   ├── globals.css             # Tailwind v4 @theme semantic tokens, focus-visible, reduced-motion, forced-colors
│   │   ├── page.tsx                # Session gating, Socket.IO lifecycle, dynamic document.title
│   │   ├── loading.tsx             # WorkspaceSkeleton route fallback
│   │   ├── error.tsx               # Client error boundary (AppErrorView)
│   │   ├── not-found.tsx           # 404 screen
│   │   ├── icon.svg                # Accent chat-bubble SVG favicon/icon
│   │   ├── opengraph-image.tsx     # next/og 1200×630 brand card
│   │   ├── auth/error/page.tsx     # Auth.js error route (AuthErrorView)
│   │   ├── api/auth/[...nextauth]/route.ts
│   │   ├── api/profile/route.ts    # Authenticated PATCH /api/profile (name, avatarColor, avatarMode)
│   │   └── dev/{ui,chat,shell,states}/ # Dev-only visual fixtures (return 404 in production)
│   └── components/
│       ├── Providers.tsx, AuthCard.tsx, AuthErrorView.tsx, JoinScreen.tsx
│       ├── ui/                     # Avatar, Badge, Button, Checkbox, Drawer, IconButton, Input, Modal, Skeleton, Spinner, Textarea
│       └── chat/                   # ChatWorkspace, ChannelSidebar, RoomList, RoomListItem, UserFooter, RoomHeader, ConnectionBanner, NoticeBanner, MessageFeed, MessageItem, SystemMessage, EmptyRoomState, JumpToLatestPill, TypingIndicator, MessageComposer, OnlineUsersSidebar, CreateRoomModal, EditRoomModal, DeleteRoomDialog, ProfileModal, WorkspaceSkeleton, UserAvatar
└── tests/                          # 15 Vitest test files (116 tests total: server, auth, security, Prisma, UI, axe, contrast)
```

---

## 6. Data Model (`prisma/schema.prisma`)

- **Enum `AvatarMode`:** `PHOTO` | `COLOR`
- **`User`:** `id` (cuid), `name?`, `email?` (unique), `emailVerified?`, `image?`, `avatarColor` (default `"#6366f1"`), `avatarMode` (`AvatarMode`, default `PHOTO`), `lastRoomId?`, `createdAt`, `updatedAt`. Relations: `accounts`, `sessions`, `ownedRooms`, `memberships`, `messages`.
- **`Account`:** Auth.js OAuth provider link (`provider`, `providerAccountId` unique; cascade delete with `User`).
- **`Session`:** Auth.js database session (`sessionToken` unique, `userId`, `expires`; cascade delete with `User`).
- **`VerificationToken`:** Auth.js standard verification token (`identifier`, `token`).
- **`Room`:** `id` (cuid), `slug` (unique), `name`, `description` (default `""`), `isPrivate` (default `false`), `ownerId?` (`SetNull` on user delete), `createdAt`, `updatedAt`. Relations: `owner`, `memberships`, `messages`.
- **`Membership`:** `id` (cuid), `userId`, `roomId`, `lastReadAt` (default `now()`, unused by UI today), `role` (default `"member"`), `createdAt`. Unique `(userId, roomId)`.
- **`Message`:** `id` (cuid), `roomId`, `userId?` (`SetNull` on user delete), `senderName`, `senderAvatarColor?`, `content` (`@db.Text`), `type` (default `"message"`), `createdAt`. Index: `@@index([roomId, createdAt(sort: Desc)])`.

---

## 7. Socket.IO Event Contract (`/api/socketio`)

All connections authenticate in `io.use()` via the Auth.js session cookie (`__Secure-authjs.session-token` or `authjs.session-token`), attaching `socket.data.user` (`AuthenticatedUser`). Unauthenticated handshakes fail with `Error("Unauthorized")`.

### Client → Server

| Event | Payload (Zod schema) | Rate Limit (per `socket.id`) | Authorization & Behavior | Ack Shape |
| --- | --- | --- | --- | --- |
| `join_room` | `{ roomId }` (`roomSlugSchema`, max 24) | 10 / 30s | Checks room exists & `canAccessRoom` (public or owner/member). Persists `User.lastRoomId`. Emits `room_history` (50 latest), join/leave system messages, `room_users`, throttled `room_counts`, `typing_update`. | `{ ok, user?, roomId?, error? }` |
| `create_room` | `{ name, description?, isPrivate? }` (name ≤24, desc ≤80) | 3 / 60s | Slugifies via `slugifyRoomName`; creator becomes `ownerId` + `owner` membership. Broadcasts `rooms_list` only to authorized sockets if private. | `{ ok, room?, error? }` |
| `edit_room` | `{ roomId, name?, description?, isPrivate? }` | 5 / 60s | Owner-only (`roomMeta.ownerId === authUser.id`); rejects default/unowned rooms with `Forbidden`. | `{ ok, room?, error? }` |
| `delete_room` | `{ roomId }` | 3 / 60s | Owner-only. Emits `room_deleted`, removes room sockets, deletes room, refreshes `rooms_list`. | `{ ok, roomId?, error? }` |
| `send_message` | `{ content }` (trimmed 1–2000 chars) | 10 / 10s | Must have joined a room and pass `canAccessRoom`. Persists message, clears typing, broadcasts `new_message`. | `{ ok, message?, error? }` |
| `load_more_history` | `{ roomId, cursor, limit? (1–50) }` | 20 / 10s | Must have joined a room & pass `canAccessRoom`. Returns up to `limit` older messages before `cursor` in chronological order. | `{ ok, messages?, hasMore?, nextCursor?, error? }` |
| `typing_start` | `undefined` (rejects non-empty payload) | 15 / 10s | Sets typing keyed by `socket.id`, broadcasts `typing_update`. | Optional error ack |
| `typing_stop` | `undefined` | None | Clears sender's typing entry, broadcasts `typing_update`. | Optional error ack |
| `disconnect` | *(built-in)* | — | Removes presence, clears typing, broadcasts leave notice, `room_users`, throttled `room_counts`. | — |

### Server → Client

- `rooms_list`: `RoomSummary[]`
- `room_counts`: `Record<string, number>` (public rooms only; trailing-edge throttled ≤ 1/s)
- `room_history`: `{ roomId, messages, hasMore, nextCursor }`
- `new_message`: `ChatMessage`
- `room_users`: `OnlineUser[]`
- `typing_update`: `TypingUser[]` (`{ id, username }[]`, keyed by `socket.id`)
- `room_deleted`: `{ roomId }`
- `rate_limited`: `{ event, retryAfterMs, message }`

---

## 8. Authentication Flow

- **Providers:** GitHub and Google via Auth.js v5 (`src/auth.ts`).
- **Sessions:** Database sessions (`strategy: "database"`) stored in PostgreSQL `Session` table via `@auth/prisma-adapter`.
- **Socket.IO handshake:** `src/server/auth.ts` reads the session cookie from `socket.handshake.headers.cookie`, looks up `Session` + `User` in Prisma, verifies `expires > new Date()`, and attaches `socket.data.user`.
- **Account linking:** Default safe behavior (`allowDangerousEmailAccountLinking` is **not** enabled). Signing in with a second OAuth provider sharing an existing email redirects to `/auth/error?error=OAuthAccountNotLinked`.
- **Profile updates:** `PATCH /api/profile` updates `name`, `avatarColor`, and `avatarMode` in Postgres; the client calls `updateSession()` and reconnects the socket after `100ms` so `socket.data.user` refreshes.

---

## 9. State & Scaling

| Data | Backing Store | Fallback (no `REDIS_URL`) | TTL / Notes |
| --- | --- | --- | --- |
| Users, Accounts, Sessions, Rooms, Memberships, Messages | PostgreSQL (Neon) via Prisma 7 | `InMemoryChatStateStore` (dev only; socket auth fails closed without `DATABASE_URL`) | Persistent |
| Socket.IO cross-instance room fanout | Redis Pub/Sub (`@socket.io/redis-adapter`) | Single-process Socket.IO | Real-time pub/sub |
| Online user presence (`chat:socket:<id>`, `chat:room:<id>:sockets`) | `RedisPresenceStore` | `InMemoryPresenceStore` | `90s` socket key TTL (refreshed on `getUser()`), `180s` room set TTL |
| Typing state (`chat:typing:<room>:<id>`) | `RedisPresenceStore` | `InMemoryPresenceStore` | `5s` TTL |
| Rate-limit counters (`chat:rl:<event>:*`) | `RedisChatRateLimiter` (with `RateLimiterMemory` insurance limiter) | `InMemoryChatRateLimiter` | Per-event window (10s–60s) |

---

## 10. Security Measures & Known Gaps

- **Implemented:** `ALLOWED_ORIGINS` CORS allowlist (fails closed in production); CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` in `next.config.mjs`; Zod validation on all socket events and `/api/profile`; per-socket rate limiting; server-derived identity (`socket.data.user`); safe plain-text & React-node rendering (never `dangerouslySetInnerHTML`); non-root Docker runtime user (`app`).
- **Known gaps:**
  - CSP currently allows `'unsafe-inline'` for scripts/styles (required by Next.js inline hydration scripts without nonce middleware).
  - Rate limiting is keyed by `socket.id` rather than `userId` (reconnecting yields a fresh socket bucket).
  - `PATCH /api/profile` does not have an HTTP rate limiter.
  - No private-room member invite/revoke UI yet (`Membership` table and `addMember()` exist in code, but no socket event/UI exposes them).

---

## 11. Deployment Summary (Render)

- Built and run via `Dockerfile` (`npm run build` → `node dist/server/index.js --prod`).
- Health endpoints: `GET /healthz` (liveness, `200`/`503`) and `GET /readyz` (DB + Redis readiness with 3s timeout, `200`/`503`).
- **Migration rule:** Always write additive migrations and run `npx prisma migrate deploy` against Neon **before** redeploying new application code that queries new columns (otherwise Auth.js / Prisma queries fail with missing-column errors).
- See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full Render operations, env vars, OAuth URIs, and secret rotation.

---

## 12. Implemented Features, Known Limitations & Roadmap

### Implemented
- GitHub & Google OAuth sign-in, database sessions, custom `/auth/error` page
- Public & private rooms, owner edit/delete (type-to-confirm), room filter (>8 rooms)
- Real-time messaging, 50-message cursor pagination + infinite scroll upward
- Message grouping (5 min / same local day), locale date separators, emoji-only rendering, safe fenced/inline code blocks with Copy, `>1200`-char collapse, hover/focus/touch Copy toolbar, client-side system-message noise collapsing
- Auto-growing composer (IME-safe, 90%/100% counter), `"Jump to latest"` pill, `ConnectionBanner`, debounced `TypingIndicator`
- Profile modal (`displayName`, `OAuth photo` vs. `Color initials`, `avatarMode` persistence)
- WCAG 2.2 AA accessibility pass + automated `axe-core` & token contrast tests

### Known Bugs / Limitations
- `room_counts` broadcasts only public room counts; private room counts update on full `rooms_list` events.
- `next lint` emits a Next.js 15 deprecation notice (removal planned in Next.js 16).

### Not Implemented Yet / Roadmap
- **Step 8a:** Unread message count badges (`Membership.lastReadAt` exists in schema but is not yet updated/queried) and `@mentions`
- **Step 8b:** Message edit, delete, emoji reactions, and threaded replies
- **Step 8c:** Rich Markdown formatting and file/image uploads
- **Step 8d:** Direct messages (DMs), private-room invite/member management UI, full-text search, read receipts / "seen" status, moderation tools, and Playwright E2E tests

---

## 13. Conventions for Agents

1. Read `CLAUDE.md` before starting any task; do only what is requested.
2. Always show a numbered plan (files, new dependencies with one-line reasons, risks) and wait for user approval before editing code.
3. Use semantic design tokens from `src/app/globals.css` and shared primitives from `src/components/ui/` — no new hardcoded zinc/indigo hex/utility classes.
4. Keep server and client types synchronized in `src/types/chat.ts` and validate every socket/API payload with Zod in `src/types/schemas.ts`.
5. Keep Prisma migrations strictly additive and backward compatible; never run migrations against the user's production DB without explicit instruction.
6. Never print, log, or commit `.env` secrets or real connection strings.
7. After code changes, run `npx tsc --noEmit`, `npm run lint`, `npm test`, and `npm run build` and fix all failures.
8. Do not edit documentation files (`CLAUDE.md`, `README.md`, `UI.md`, etc.) unless explicitly asked.
