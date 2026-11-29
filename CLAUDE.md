# PulseChat (`nextjs-realtime-chat`) — Project Context

> **Purpose of this file:** Give Claude complete, up-to-date technical context on the codebase, what has been implemented through production hardening (Steps 1–7 + Google OAuth polish), and what optional product/ops features remain for future iterations.

---

## 1. Project Overview

**PulseChat** is a production-ready, real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL (Neon) + Prisma 7**, **Redis (optional for multi-instance scaling)**, **Auth.js v5 (GitHub + Google OAuth)**, **TypeScript**, and **Tailwind CSS v4**.

- **Current maturity:** Production-ready core deployed on stateful container hosting (Docker / Render / Fly.io / Railway). All 5 original MVP bugs are fixed, 20 Vitest unit & integration tests pass, and CI verifies typecheck, lint, tests, build, and Docker image creation.
- **Database:** Neon PostgreSQL (`DATABASE_URL` pooled for runtime via `@prisma/adapter-pg`, `DIRECT_URL` direct for Prisma CLI migrations via `prisma.config.ts`, `DATABASE_URL_TEST` for isolated DB integration tests).
- **Scaling:** Optional Redis via `REDIS_URL` (`@socket.io/redis-adapter`, TTL-backed presence/typing store, and `RateLimiterRedis`); gracefully falls back to in-memory stores in local dev when `REDIS_URL` is unset.

---

## 2. Tech Stack & Commands

| Layer | Technology |
| --- | --- |
| Framework | Next.js `^15.1.0` (App Router) + React `^19.0.0` |
| Real-time | `socket.io` `^4.8.1` + `socket.io-client` `^4.8.1` + `@socket.io/redis-adapter` `^8` |
| Database | PostgreSQL (Neon) + Prisma `^7.10.1` + `@prisma/adapter-pg` + `pg` |
| Auth | Auth.js / `next-auth@5.0.0-beta.32` + `@auth/prisma-adapter` (database sessions, GitHub + Google OAuth) |
| Validation & Rate Limiting | `zod` `^3`, `rate-limiter-flexible` `^7`, `ioredis` `^5` |
| Styling | Tailwind CSS `^4.0.0` (`@tailwindcss/postcss`), `lucide-react`, dark theme |
| Language & Tooling | TypeScript `^5.7.0` (frontend + `src/server/`), `tsx` (dev), `tsc -p tsconfig.server.json` (`dist/`), ESLint 9 flat config, Prettier, Vitest `^3` |

### Scripts (`package.json`)
- `npm run dev` → `tsx src/server/index.ts` (custom Next.js + Socket.IO server in dev)
- `npm run build` → `next build && npm run build:server` (builds `.next/` and compiles `src/server/` to `dist/`)
- `npm run build:server` → `tsc -p tsconfig.server.json`
- `npm start` → `node dist/server/index.js --prod`
- `npm run lint` → `next lint` (ESLint 9 flat config via `eslint.config.mjs`)
- `npm test` → `vitest run` (runs all unit, Socket.IO, security, auth, readiness, and optional Prisma DB tests)
- `npx tsc --noEmit` → strict TypeScript typecheck across client, server, and tests
- `npm run db:generate` → `prisma generate` (also wired in `postinstall`)
- `npm run db:seed` → `prisma db seed` (`tsx prisma/seed.ts`, upserts 4 default rooms)

### Environment Variables (`.env.example`)
- **Runtime:** `NODE_ENV`, `HOSTNAME` (`localhost` in dev, `0.0.0.0` in prod), `PORT` (default `3000`)
- **Security:** `ALLOWED_ORIGINS` (comma-separated; **fails closed** in production if unset)
- **Database (Neon):** `DATABASE_URL` (pooled), `DIRECT_URL` (direct unpooled for migrations), `DATABASE_URL_TEST` (optional test branch)
- **Auth.js v5:** `AUTH_SECRET`, `AUTH_TRUST_HOST`, `AUTH_URL`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- **Scaling (optional):** `REDIS_URL` (enables Redis adapter, TTL presence/typing, and Redis rate limiting)

---

## 3. Architecture & File Map

```text
c:\nextjs-realtime-chat\
├── Dockerfile                      # Multi-stage node:22-alpine (non-root user, prod deps, /healthz check)
├── .dockerignore
├── .github/workflows/ci.yml        # CI: npm ci, tsc --noEmit, lint, test, build, docker build
├── docs/DEPLOYMENT.md              # Fly.io & Railway deployment, sticky sessions / WS transport notes
├── prisma.config.ts                # Prisma 7 CLI config (DIRECT_URL for migrations, tsx seed)
├── prisma/
│   ├── schema.prisma               # Auth.js models (User, Account, Session, VerificationToken) + Room, Membership, Message
│   ├── seed.ts                     # Idempotent seed for general, tech, design, random
│   └── migrations/                 # 20261129000000_init + 20261129000100_add_user_last_room
├── next.config.mjs                 # Security headers (CSP, X-Frame-Options, etc.) + OAuth avatar remotePatterns
├── tsconfig.json                   # Strict TS config (noEmit)
├── tsconfig.server.json            # Server build config -> dist/ (CommonJS)
├── vitest.config.ts                # Vitest config with @/* alias
├── src/
│   ├── auth.ts                     # Lazy NextAuth v5 config (PrismaAdapter, database sessions, GitHub + Google, pages)
│   ├── types/
│   │   ├── chat.ts                 # Source of truth for shared TS interfaces & Socket.IO event maps
│   │   └── schemas.ts              # Shared Zod schemas for all client->server payloads & profile updates
│   ├── lib/
│   │   ├── socket.ts               # Typed singleton socket.io-client (path: /api/socketio, withCredentials: true)
│   │   └── chatActions.ts          # Client socket action helpers (rejoinOnReconnect, switchRoomWithAck)
│   ├── server/
│   │   ├── index.ts                # HTTP server (/healthz, /readyz, Next handler), Redis/Prisma wiring, graceful shutdown
│   │   ├── socket.ts               # Typed Socket.IO server, io.use() auth, Zod validation, rate limits, pagination
│   │   ├── auth.ts                 # Cookie parser & Prisma session token verifier for Socket.IO handshake
│   │   ├── cors.ts                 # ALLOWED_ORIGINS parser (fails closed in prod)
│   │   ├── db.ts                   # Singleton PrismaClient with @prisma/adapter-pg
│   │   ├── state.ts                # Async ChatStateStore interface + InMemoryChatStateStore
│   │   ├── prismaState.ts          # PrismaChatStateStore (rooms, messages, memberships, lastRoomId)
│   │   ├── presence.ts             # Async ChatPresenceStore + InMemoryPresenceStore + TTL RedisPresenceStore
│   │   ├── rateLimiter.ts          # ChatRateLimiter + InMemoryChatRateLimiter + RedisChatRateLimiter
│   │   ├── redis.ts                # ioredis client/pub/sub + @socket.io/redis-adapter
│   │   └── readiness.ts            # /readyz check helper (DB + Redis with 3s timeout)
│   ├── app/
│   │   ├── layout.tsx              # Root layout with dark theme + SessionProvider
│   │   ├── page.tsx                # Authenticated chat workspace container + Socket.IO lifecycle
│   │   ├── auth/error/page.tsx     # Custom Auth.js error page (clear OAuthAccountNotLinked message)
│   │   └── api/
│   │       ├── auth/[...nextauth]/route.ts
│   │       └── profile/route.ts    # Authenticated PATCH /api/profile (display name + avatar color)
│   └── components/
│       ├── Providers.tsx           # NextAuth SessionProvider wrapper
│       ├── JoinScreen.tsx          # GitHub & Google OAuth sign-in screen
│       └── ChatWorkspace.tsx       # 3-column UI: channels, infinite-scroll feed, composer, online users, profile & room edit
└── tests/
    ├── helpers/socketServer.ts     # Ephemeral-port Socket.IO integration test harness
    ├── chat-socket.test.ts         # Typing isolation, reconnect/switch, throttled room_counts, 50-msg pagination
    ├── chat-client-handlers.test.ts# Reconnect fallback & room-switch error reversion
    ├── chat-security.test.ts       # CORS, Zod validation rejections, per-socket rate limiting
    ├── chat-auth.test.ts           # Cookie parsing, unauth rejection, private rooms, owner edit/delete, lastRoomId
    ├── prisma-store.test.ts        # Neon test-branch persistence & cursor pagination (skips if DATABASE_URL_TEST unset)
    └── readiness.test.ts           # /readyz checks & InMemoryPresenceStore
```

---

## 4. Socket.IO Event Contract (`/api/socketio`)

Every connection is authenticated in `io.use()` via the Auth.js database session cookie (`__Secure-authjs.session-token` or `authjs.session-token`), attaching `socket.data.user` (`AuthenticatedUser`) and rejecting unauthenticated handshakes with `Unauthorized`. All payloads are validated with Zod (`src/types/schemas.ts`) and rate-limited per socket.

### Client → Server
| Event | Payload | Behavior & Ack |
| --- | --- | --- |
| `join_room` | `{ roomId }` | Identity comes strictly from `socket.data.user`. Checks room existence & private-room access, persists `User.lastRoomId`, leaves previous room, emits `room_history` (latest 50 + `hasMore` + `nextCursor`), broadcasts join notice, `room_users`, throttled `room_counts`, and `typing_update`. Ack: `JoinRoomAck`. |
| `create_room` | `{ name, description?, isPrivate? }` | Slugifies name, sets creator as `ownerId` + `owner` membership, broadcasts `rooms_list` (only to authorized sockets for private rooms). Ack: `CreateRoomAck`. |
| `edit_room` | `{ roomId, name?, description?, isPrivate? }` | Owner-only; rejects default/unowned rooms and non-owners with `Forbidden`. Ack: `EditRoomAck`. |
| `delete_room` | `{ roomId }` | Owner-only; emits `room_deleted` to room members, removes room, refreshes `rooms_list`. Ack: `DeleteRoomAck`. |
| `send_message` | `{ content }` | Checks room access, persists message (`userId`, `senderName`, `senderAvatarColor`, `avatarImage`), clears typing, broadcasts `new_message`. Ack: `SendMessageAck`. |
| `load_more_history` | `{ roomId, cursor, limit? }` | Checks room access; returns up to 50 older messages before `cursor` in chronological order + `hasMore` + `nextCursor`. Ack: `LoadMoreHistoryAck`. |
| `typing_start` | _(none)_ | Rejects non-empty payloads; sets TTL-backed typing keyed by `socket.id`; broadcasts `typing_update` (`TypingUser[]`). |
| `typing_stop` | _(none)_ | Clears sender's `socket.id` typing entry and broadcasts `typing_update`. |
| `disconnect` | _(built-in)_ | Removes presence, clears typing, broadcasts leave notice, `room_users`, and throttled `room_counts`. |

### Server → Client
- `rooms_list`: `RoomSummary[]` (public rooms + private rooms the user owns/belongs to)
- `room_counts`: `Record<string, number>` (throttled to ≤1/s trailing-edge on join/leave/disconnect)
- `room_history`: `{ roomId, messages, hasMore, nextCursor }` (latest 50 messages)
- `new_message`: `ChatMessage` (includes `avatarImage` when available)
- `room_users`: `OnlineUser[]` (includes `userId` and `avatarImage`)
- `typing_update`: `TypingUser[]` (`{ id, username }[]`, keyed by `socket.id`)
- `room_deleted`: `{ roomId }` (triggers client fallback to `#general` + notice banner)
- `rate_limited`: `{ event, retryAfterMs, message }`

---

## 5. Completed Milestones

- **Step 1 — Foundation:** ESLint 9 flat config, Prettier, `.editorconfig`, `.env.example`, `README.md`, `.gitignore`, `GET /healthz`, graceful `SIGTERM`/`SIGINT` shutdown, GitHub Actions CI.
- **Step 2 — Bug Fixes (Test-First):** Vitest + Socket.IO integration harness; fixed duplicate-username typing collision (`socket.id` keying), reconnect fallback to `#general` + banner, room-switch ack/typing cleanup, and throttled `room_counts`.
- **Step 3 — TypeScript Server:** Migrated `server.mjs` → `src/server/` (`index.ts`, `socket.ts`, `state.ts`), shared `ServerToClientEvents`/`ClientToServerEvents`, `tsx` dev runner, `tsc -p tsconfig.server.json` → `dist/` production build.
- **Step 4 — Security Hardening:** Shared Zod validation, `ALLOWED_ORIGINS` CORS (fail-closed in prod), per-socket rate limiting (`rate-limiter-flexible`), HTTP security headers (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), plain-text message rendering.
- **Step 5 — Persistence:** Neon PostgreSQL + Prisma 7 (`prisma.config.ts` + `@prisma/adapter-pg`), Auth.js-compatible schema + `Room`/`Membership`/`Message` with `(roomId, createdAt DESC)` index, seed script, `PrismaChatStateStore`, 50-message history + `load_more_history` infinite scroll with scroll-position preservation, `DATABASE_URL_TEST` integration test.
- **Step 6 — Authentication & Authorization:** Auth.js v5 (`next-auth@5.0.0-beta.32`) + `@auth/prisma-adapter` database sessions, GitHub & Google OAuth, `io.use()` cookie verification, `PATCH /api/profile`, private-room membership enforcement, owner-only edit/delete, `User.lastRoomId` persistence, custom `/auth/error` page for `OAuthAccountNotLinked` (keeping `allowDangerousEmailAccountLinking: false`), and OAuth profile avatars via `next/image`.
- **Step 7 — Horizontal Scaling & Deployment:** `@socket.io/redis-adapter`, `ioredis`, TTL-backed `RedisPresenceStore`, `RedisChatRateLimiter` (optional fallback to in-memory when `REDIS_URL` is unset), `GET /readyz` DB + Redis probe, multi-stage non-root `Dockerfile`, `docs/DEPLOYMENT.md`, CI Docker image build.

---

## 6. Remaining Optional / Future Roadmap

These are **not** required for the current production baseline, but are natural next steps if expanding the product:
- **Private room member management:** UI & socket events to invite/remove users on private rooms (`Membership` table and `addMember` store method already exist).
- **Rich chat features:** Direct messages (DMs), unread badges & `@mentions` / push notifications (`Membership.lastReadAt` is already in the schema), message edit/delete, emoji reactions, threaded replies, Markdown/code blocks, file/image uploads (S3/R2 presigned URLs), and full-text search.
- **Observability & E2E testing:** Structured JSON logging (Pino), error tracking (Sentry), Prometheus/OpenTelemetry metrics, and Playwright multi-browser E2E tests.
