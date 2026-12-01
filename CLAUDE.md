# PulseChat (`nextjs-realtime-chat`) — Project Context

> Last verified against commit `4beb9db` (Steps 8a, 8b, and 8c complete).

---

## 1. Overview & Maturity

**PulseChat** is a real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL (Neon) + Prisma 7**, **Auth.js v5 (GitHub + Google OAuth)**, optional **Redis** (`ioredis` + `@socket.io/redis-adapter`), optional **Cloudflare R2** (`@aws-sdk/client-s3`), **TypeScript**, and **Tailwind CSS v4**.

- **Production-ready now:** Core multi-room real-time messaging, PostgreSQL persistence with cursor-based history pagination (50 messages/page), GitHub & Google OAuth with database-backed sessions, private rooms (owner access + membership check), owner-only room edit/delete, profile settings (`name`, `avatarColor`, `avatarMode`, `readReceipts`), Socket.IO Zod validation & per-socket rate limiting, CORS allowlist & HTTP security headers, optional Redis adapter/presence/heartbeat/rate-limiting, `/healthz` & `/readyz` probes, Docker multi-stage build, Render deployment, WCAG 2.2 AA UI (UI-0 through UI-7), **Step 8a** (read state, unread counts, `@mentions`, `"Seen by"` reciprocal read receipts, optimistic delivery status + retry), **Step 8b** (inline message edit, soft delete with room-owner moderation, emoji reactions, quote-replies), and **Step 8c** (sanitized markdown rendering and optional Cloudflare R2 image uploads with magic-byte/dimension validation and orphan cleanup).
- **Not yet implemented:** **Step 8d** (direct messages / DMs, private-room invite/member management UI, full-text search, additional moderation tools, and Playwright E2E tests).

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
| Markdown | `react-markdown`, `remark-gfm`, `remark-breaks`, `rehype-sanitize` | installed in `package.json` |
| Object Storage | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | installed in `package.json` |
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
| `npm test` | Runs `vitest run` (all 23 test suites, 160 tests) |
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
| `REDIS_URL` | Optional | `src/server/index.ts`, `src/server/redis.ts` | `redis://localhost:6379` | Enables `@socket.io/redis-adapter`, `RedisPresenceStore`, `RedisChatRateLimiter`, and distributed cleanup lock. Falls back to in-memory when unset. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` | Optional (all 5 required together) | `src/server/r2.ts`, `next.config.mjs` | See `.env.example` | Enables Cloudflare R2 direct presigned image uploads and adds R2 origins to CSP. When unset, upload UI is hidden cleanly (`server_config.uploadsEnabled = false`). |

---

## 5. Architecture & File Map

```text
├── Dockerfile                      # Multi-stage node:22-alpine (non-root user `app`, /healthz HEALTHCHECK)
├── .github/workflows/ci.yml        # CI: npm ci, tsc --noEmit, lint, test, build, docker build
├── prisma.config.ts                # Prisma 7 CLI config (DIRECT_URL, tsx prisma/seed.ts)
├── prisma/
│   ├── schema.prisma               # AvatarMode, AttachmentStatus + User, Account, Session, VerificationToken, Room, Membership, Message, MessageMention, Reaction, Attachment
│   ├── seed.ts                     # Idempotent seed for general, tech, design, random
│   └── migrations/
│       ├── 20261129000000_init/
│       ├── 20261129000100_add_user_last_room/
│       ├── 20261129000200_add_user_avatar_mode/
│       ├── 20261130000000_step8a_read_state_mentions/
│       ├── 20261130000100_step8b_edit_delete_reactions_replies/
│       └── 20261130000200_step8c_attachments/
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
│   │   ├── messageContent.ts       # isEmojiOnlyMessage, escapeUnclosedCodeFences, getSafeLinkInfo, legacy parser
│   │   ├── seenBy.ts               # Reciprocal "Seen by" reader formatting & message-to-reader lookup
│   │   ├── systemMessages.ts       # Client-side system-message noise reduction transform
│   │   ├── roomSlug.ts             # Shared slugifyRoomName (client + server)
│   │   ├── authErrors.ts           # Auth.js error code → friendly title/description mapper
│   │   └── cn.ts                   # clsx + tailwind-merge helper
│   ├── hooks/
│   │   ├── useMessageScroll.ts     # Bottom-proximity auto-scroll, prepend scroll restoration, unreadBelowCount
│   │   ├── useReadReceipts.ts      # Visible-bottom mark_read emitter & unread divider clearance
│   │   ├── useImageUploads.ts      # Presign → XHR progress PUT → confirm_upload client workflow
│   │   ├── useTypingEmitter.ts     # Debounced typing_start / typing_stop
│   │   ├── useDrawers.ts           # Left/right drawer state, room-switch & Escape cleanup
│   │   └── useRoomActions.ts       # Room switch/create/edit/delete socket actions
│   ├── server/
│   │   ├── index.ts                # HTTP server (/healthz, /readyz, Next handler), Redis/Prisma/R2 wiring, cleanup timer, shutdown
│   │   ├── socket.ts               # Typed Socket.IO server, io.use() auth, Zod, rate limits, presence heartbeat, Steps 8a–8c handlers
│   │   ├── auth.ts                 # Cookie parser & Prisma session verifier for Socket.IO handshake
│   │   ├── cors.ts                 # ALLOWED_ORIGINS parser (fails closed in prod)
│   │   ├── db.ts                   # Singleton PrismaClient with @prisma/adapter-pg
│   │   ├── state.ts                # ChatStateStore interface + InMemoryChatStateStore
│   │   ├── prismaState.ts          # PrismaChatStateStore
│   │   ├── presence.ts             # ChatPresenceStore + InMemoryPresenceStore + RedisPresenceStore (with avatarMode + heartbeat refresh)
│   │   ├── rateLimiter.ts          # ChatRateLimiter + InMemoryChatRateLimiter + RedisChatRateLimiter
│   │   ├── redis.ts                # ioredis client/pub/sub + @socket.io/redis-adapter
│   │   ├── r2.ts                   # Cloudflare R2 S3 client abstraction (presign, HEAD, prefix GET, delete)
│   │   ├── imageInspect.ts         # Zero-dep PNG/JPEG/WebP/GIF magic-byte & dimension (<=8000px) inspector
│   │   ├── attachmentCleanup.ts    # Retry-safe orphan PENDING (>1h) & DELETED R2 cleanup with optional Redis lock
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
│       └── chat/                   # ChatWorkspace, ChannelSidebar, RoomList, RoomListItem, UserFooter, RoomHeader, ConnectionBanner, NoticeBanner, MessageFeed, MessageItem, MarkdownContent, MessageAttachments, ImageLightbox, SeenByIndicator, SystemMessage, EmptyRoomState, JumpToLatestPill, TypingIndicator, MessageComposer, OnlineUsersSidebar, CreateRoomModal, EditRoomModal, DeleteRoomDialog, DeleteMessageDialog, ProfileModal, WorkspaceSkeleton, UserAvatar
└── tests/                          # 23 Vitest test files (160 tests total: server, auth, security, presence, Prisma, Steps 8a–8c, UI, axe, contrast)
```

---

## 6. Data Model (`prisma/schema.prisma`)

- **Enums:** `AvatarMode` (`PHOTO | COLOR`), `AttachmentStatus` (`PENDING | READY | DELETED`).
- **`User`:** `id` (cuid), `name?`, `email?` (unique), `emailVerified?`, `image?`, `avatarColor` (default `"#6366f1"`), `avatarMode` (`AvatarMode`, default `PHOTO`), `readReceipts` (`Boolean`, default `true`), `lastRoomId?`, `createdAt`, `updatedAt`. Relations: `accounts`, `sessions`, `ownedRooms`, `memberships`, `messages`, `mentions`, `reactions`, `attachments`.
- **`Account` / `Session` / `VerificationToken`:** Auth.js standard OAuth + database session tables (cascade delete with `User`).
- **`Room`:** `id` (cuid), `slug` (unique), `name`, `description` (default `""`), `isPrivate` (default `false`), `ownerId?` (`SetNull` on user delete), `createdAt`, `updatedAt`. Relations: `owner`, `memberships`, `messages`, `attachments`.
- **`Membership`:** `id` (cuid), `userId`, `roomId`, `lastReadAt` (default `now()`), `lastReadMessageId?` (FK to `Message`, `SetNull`), `role` (default `"member"`), `createdAt`. Unique `(userId, roomId)`. Upserted on `join_room` for public rooms too.
- **`Message`:** `id` (cuid), `roomId`, `userId?` (`SetNull`), `clientId?` (unique with `userId` for idempotent sends), `senderName`, `senderAvatarColor?`, `content` (`@db.Text`), `type` (default `"message"`), `editedAt?`, `deletedAt?`, `replyToId?` (self-ref `SetNull`), `createdAt`. Index: `@@index([roomId, createdAt(sort: Desc)])`.
- **`MessageMention`:** `id`, `messageId` (cascade), `userId` (cascade), `createdAt`. Unique `(messageId, userId)`, index `(userId)`.
- **`Reaction`:** `id`, `messageId` (cascade), `userId` (cascade), `emoji`, `createdAt`. Unique `(messageId, userId, emoji)`, index `(messageId)`.
- **`Attachment`:** `id`, `messageId?` (`SetNull`), `uploaderId` (cascade), `roomId` (cascade), `key` (unique), `fileName`, `mime`, `size`, `width?`, `height?`, `status` (`AttachmentStatus`, default `PENDING`), `createdAt`. Indexes: `(messageId)`, `(uploaderId, createdAt)`, `(status, createdAt)`.

---

## 7. Socket.IO Event Contract (`/api/socketio`)

All connections authenticate in `io.use()` via the Auth.js session cookie (`__Secure-authjs.session-token` or `authjs.session-token`), attaching `socket.data.user` (`AuthenticatedUser`). Each socket also joins the personal room `user:<userId>` for multi-tab sync and receives `server_config`, `rooms_list`, and `unread_counts` on connect.

### Client → Server

| Event | Payload (Zod schema) | Rate Limit (per `socket.id`) | Authorization & Behavior | Ack Shape |
| --- | --- | --- | --- | --- |
| `join_room` | `{ roomId }` (`roomSlugSchema`, max 24) | 10 / 30s | Checks room exists & `canAccessRoom`. Upserts `Membership`, persists `User.lastRoomId`. Emits `room_history` (50 latest with reactions, attachments, `lastReadMessageId`, reciprocal `readStates`), system join/leave, `room_users`, throttled `room_counts`, `typing_update`. | `{ ok, user?, roomId?, error? }` |
| `create_room` | `{ name, description?, isPrivate? }` | 3 / 60s | Slugifies via `slugifyRoomName`; creator becomes `ownerId` + `owner` membership. | `{ ok, room?, error? }` |
| `edit_room` | `{ roomId, name?, description?, isPrivate? }` | 5 / 60s | Owner-only (`roomMeta.ownerId === authUser.id`). | `{ ok, room?, error? }` |
| `delete_room` | `{ roomId }` | 3 / 60s | Owner-only. Emits `room_deleted`, removes sockets, deletes room, refreshes `rooms_list`. | `{ ok, roomId?, error? }` |
| `send_message` | `{ content (0–2000; >=1 if no attachments), clientId?, replyToId?, mentionedUserIds? (<=10), attachmentIds? (<=4) }` | 10 / 10s | Must have joined room & pass `canAccessRoom`. Idempotent by `(userId, clientId)`. Validates `replyToId` (same room, not deleted), `mentionedUserIds`, and `attachmentIds` (owner, same room, `READY`, unattached). Emits `new_message` and `unread_update` to offline/other-room members. | `{ ok, message?, clientId?, error? }` |
| `edit_message` | `{ messageId, content (1–2000), mentionedUserIds? }` | 10 / 30s | Author-only, non-deleted, `canAccessRoom`. Updates `editedAt` & replaces `MessageMention` rows; broadcasts `message_updated`. | `{ ok, message?, error? }` |
| `delete_message` | `{ messageId }` | 10 / 30s | Author OR room owner, `canAccessRoom`. Soft-deletes (`deletedAt`), blanks `content`, deletes mentions/reactions, marks attachments `DELETED` & best-effort deletes R2 objects; broadcasts `message_deleted`. | `{ ok, error? }` |
| `toggle_reaction` | `{ messageId, emoji (8-emoji allowlist) }` | 30 / 10s | Non-deleted message, `canAccessRoom`. Max 10 distinct emojis/message; broadcasts `reaction_update`. | `{ ok, count?, reacted?, error? }` |
| `request_upload` | `{ roomId, fileName, mime (PNG/JPEG/WebP/GIF), size (1–5 MB) }` | 10 / 60s | Requires R2 configured, `canAccessRoom`, and <= 50 MB/24h quota. Creates `PENDING` `Attachment` with server-only key `uploads/<roomId>/<userId>/<uuid>.<ext>` and 5-min presigned PUT URL. | `{ ok, attachmentId?, uploadUrl?, expiresAt?, error? }` |
| `confirm_upload` | `{ attachmentId }` | 20 / 60s | Owner-only, `PENDING`, `canAccessRoom`. `HeadObject` + range `GetObject` verify size, MIME, magic bytes, and `<= 8000x8000` dimensions. Marks `READY` or deletes R2 object & rejects. | `{ ok, attachment?, error? }` |
| `mark_read` | `{ roomId, messageId }` | 30 / 30s | Forward-only per room, coalesced/throttled to 1 DB write per `(userId, roomId)` per 2s. Syncs `unread_update` to `user:<userId>` and broadcasts `read_update` if user has `readReceipts` enabled. | `{ ok, error? }` |
| `mark_all_read` | `undefined` or `{}` | 5 / 30s | Marks all user memberships read and emits refreshed `unread_counts` to `user:<userId>`. | `{ ok, error? }` |
| `room_members` | `{ roomId, query?, limit? (1–8) }` | 20 / 10s | `canAccessRoom`. Searches members for `@mention` autocomplete. | `{ ok, members?, error? }` |
| `load_more_history` | `{ roomId, cursor, limit? (1–50) }` | 20 / 10s | `canAccessRoom`. Cursor pagination with reactions & attachments. | `{ ok, messages?, hasMore?, nextCursor?, error? }` |
| `typing_start` / `typing_stop` | `undefined` | 15 / 10s (start) | Keyed by `socket.id`; broadcasts `typing_update`. | Optional error ack |

### Server → Client

- `server_config`: `{ uploadsEnabled: boolean }`
- `rooms_list`: `RoomSummary[]`
- `room_counts`: `Record<string, number>` (public rooms only; trailing-edge throttled ≤ 1/s)
- `room_history`: `{ roomId, messages, hasMore, nextCursor, lastReadMessageId?, readStates? }`
- `new_message`: `ChatMessage`
- `message_updated`: `{ roomId, id, content, editedAt, mentionedUserIds }`
- `message_deleted`: `{ roomId, id, deletedAt, deletedBy }`
- `reaction_update`: `{ roomId, messageId, emoji, count, userIds, actorUserId, reacted }`
- `unread_counts`: `RoomUnreadCount[]` (`{ roomId, unread, mentions }`)
- `unread_update`: `{ roomId, unread?, mentions?, unreadDelta?, mentionDelta? }`
- `read_update`: `{ roomId, userId, username?, avatarColor?, avatarImage?, avatarMode?, lastReadMessageId, readAt }`
- `room_users`: `OnlineUser[]` (includes `avatarMode`)
- `typing_update`: `TypingUser[]` (`{ id, username }[]`, keyed by `socket.id`)
- `room_deleted`: `{ roomId }`
- `rate_limited`: `{ event, retryAfterMs, message }`

---

## 8. Authentication Flow

- **Providers:** GitHub and Google via Auth.js v5 (`src/auth.ts`).
- **Sessions:** Database sessions (`strategy: "database"`) stored in PostgreSQL `Session` table via `@auth/prisma-adapter`.
- **Socket.IO handshake:** `src/server/auth.ts` reads the session cookie from `socket.handshake.headers.cookie`, looks up `Session` + `User` in Prisma, verifies `expires > new Date()`, and attaches `socket.data.user`.
- **Account linking:** Default safe behavior (`allowDangerousEmailAccountLinking` is **not** enabled). Signing in with a second OAuth provider sharing an existing email redirects to `/auth/error?error=OAuthAccountNotLinked`.
- **Profile updates:** `PATCH /api/profile` updates `name`, `avatarColor`, `avatarMode`, and `readReceipts` in Postgres; the client calls `updateSession()` and reconnects the socket after `100ms` so `socket.data.user` and presence refresh.

---

## 9. State & Scaling

| Data | Backing Store | Fallback (no `REDIS_URL`) | TTL / Notes |
| --- | --- | --- | --- |
| Users, Accounts, Sessions, Rooms, Memberships, Messages | PostgreSQL (Neon) via Prisma 7 | `InMemoryChatStateStore` (dev only; socket auth fails closed without `DATABASE_URL`) | Persistent |
| Socket.IO cross-instance room fanout | Redis Pub/Sub (`@socket.io/redis-adapter`) | Single-process Socket.IO | Real-time pub/sub |
| Online user presence (`chat:socket:<id>`, `chat:room:<id>:sockets`) | `RedisPresenceStore` | `InMemoryPresenceStore` | `90s` socket key TTL (`30s` server heartbeat refresh), `180s` room set TTL |
| Typing state (`chat:typing:<room>:<id>`) | `RedisPresenceStore` | `InMemoryPresenceStore` | `5s` TTL |
| Rate-limit counters (`chat:rl:<event>:*`) | `RedisChatRateLimiter` (with `RateLimiterMemory` insurance limiter) | `InMemoryChatRateLimiter` | Per-event window (10s–60s) |

---

## 10. Security Measures & Known Gaps

- **Implemented:** `ALLOWED_ORIGINS` CORS allowlist (fails closed in production); CSP (dynamically including `R2_PUBLIC_BASE_URL` and R2 S3 upload origin when configured), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` in `next.config.mjs`; Zod validation on all socket events and `/api/profile`; per-socket rate limiting; server-derived identity (`socket.data.user`); sanitized markdown rendering (`react-markdown` + `rehype-sanitize`, no raw HTML / `dangerouslySetInnerHTML`); server-side magic-byte & dimension verification + daily quota on R2 uploads; non-root Docker runtime user (`app`).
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
- Real-time messaging, 50-message cursor pagination + infinite scroll upward, optimistic delivery status (`Sending…` / `Failed` + `Retry`) with idempotent `clientId`
- Read state (`Membership.lastReadMessageId`), per-room unread & `@mention` count badges (capped `99+`), unread divider, `"Mark all as read"`, document-title `(N)` prefix when hidden, `@mention` autocomplete & chips, reciprocal `"Seen by"` read receipts + opt-in browser mention notifications
- Inline message edit (`(edited)` tooltip), soft delete with confirmation modal & room-owner moderation (`"This message was deleted"` tombstone), 8-emoji reactions with optimistic toggle/rollback, and quote-replies with click-to-jump highlight
- Sanitized GFM markdown rendering (bold, italic, strikethrough, inline/fenced code with Copy, blockquotes, lists, safe links with hostname hover/focus, headings-as-bold; raw HTML/images/tables/iframes disabled) + collapsible composer formatting hint
- Optional Cloudflare R2 image uploads (presigned PUT, XHR progress, drag-and-drop, clipboard paste, magic-byte & `<=8000px` verification, 5 MB/file & 50 MB/day quota, aspect-ratio grid, keyboard-navigable lightbox, deletion & orphan cleanup)
- Profile modal (`displayName`, `OAuth photo` vs. `Color initials`, `avatarMode`, `readReceipts`, mention notifications)
- WCAG 2.2 AA accessibility pass + automated `axe-core` & token contrast tests

### Known Bugs / Limitations
- `room_counts` broadcasts only public room counts; private room counts update on full `rooms_list` events.
- `next lint` emits a Next.js 15 deprecation notice (removal planned in Next.js 16).

### Not Implemented Yet / Roadmap
- **Step 8d:** Direct messages (DMs), private-room invite/member management UI, full-text search, additional moderation tools, and Playwright E2E tests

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
