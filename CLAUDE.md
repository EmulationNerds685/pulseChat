# PulseChat (`nextjs-realtime-chat`) — Project Context

> **Purpose of this file:** Give Claude complete technical context on the current codebase, what is already built, known bugs/edge cases, and what is missing so we can plan and execute production-level development.

---

## 1. Project Overview

**PulseChat** is a real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **TypeScript**, and **Tailwind CSS v4**.

- **Current maturity:** Complete, working local MVP / demo (`tsc --noEmit` passes cleanly).
- **Production readiness:** Not production-ready. All state is in-memory, there is no authentication, no database, no tests, no rate limiting, and the custom Node server requires stateful hosting (not standard serverless).

---

## 2. Tech Stack & Commands

| Layer | Technology |
| --- | --- |
| Framework | Next.js `^15.1.0` (App Router) + React `^19.0.0` |
| Real-time | `socket.io` `^4.8.1` + `socket.io-client` `^4.8.1` |
| Styling | Tailwind CSS `^4.0.0` (`@tailwindcss/postcss`), dark theme (`zinc-950` / `indigo-600`) |
| Icons | `lucide-react` `^0.469.0` |
| Language | TypeScript `^5.7.0` (frontend) + ESM JavaScript (`server.mjs` backend) |

### Scripts (`package.json`)
- `npm run dev` → `node server.mjs` (runs Next.js dev mode + Socket.IO on `http://localhost:3000`)
- `npm run build` → `next build`
- `npm start` → `node server.mjs --prod`
- `npm run lint` → `next lint` (note: no ESLint config file is currently checked in)

### Environment Variables Currently Supported (`server.mjs`)
- `NODE_ENV` — production mode if `"production"` (or `--prod` CLI flag)
- `HOSTNAME` — defaults to `"localhost"`
- `PORT` — defaults to `3000`

---

## 3. Architecture & File Map

```text
c:\nextjs-realtime-chat\
├── server.mjs                      # Custom Node HTTP server wrapping Next.js + Socket.IO (/api/socketio)
├── next.config.mjs                 # Next.js config (reactStrictMode: true)
├── postcss.config.mjs              # Tailwind v4 PostCSS config
├── tsconfig.json                   # Strict TypeScript config with @/* -> ./src/* alias
├── package.json                    # Dependencies and scripts
└── src/
    ├── types/
    │   └── chat.ts                 # Shared TS interfaces: ChatMessage, RoomSummary, OnlineUser
    ├── lib/
    │   └── socket.ts               # Singleton socket.io-client instance (path: /api/socketio)
    ├── app/
    │   ├── layout.tsx              # Root layout (dark mode html, metadata)
    │   ├── globals.css             # Tailwind v4 import + custom scrollbar styles
    │   └── page.tsx                # Client container managing socket lifecycle & app state
    └── components/
        ├── JoinScreen.tsx          # Display name, avatar color picker, starting room selector
        └── ChatWorkspace.tsx       # 3-column chat UI (channels, messages + composer, online users)
```

### Data Models (`src/types/chat.ts`)
- `ChatMessage`: `{ id, type: "message" | "system", sender, senderId?, avatarColor?, content, roomId, timestamp }`
- `RoomSummary`: `{ id, name, description, userCount }`
- `OnlineUser`: `{ id, username, avatarColor }`

### Server In-Memory State (`server.mjs`)
- `rooms`: `Map<roomId, { id, name, description, messages[] }>`
  - Pre-seeded with 4 default rooms: `general`, `tech`, `design`, `random`
  - Capped at `MAX_HISTORY = 100` messages per room (FIFO eviction)
- `users`: `Map<socket.id, { id, username, avatarColor, roomId }>`
- `typingByRoom`: `Map<roomId, Set<username>>`

---

## 4. Socket.IO Event Contract (`/api/socketio`)

### Client → Server
| Event | Payload | Ack / Behavior |
| --- | --- | --- |
| `join_room` | `{ username, roomId, avatarColor }` | Validates username (max 24 chars) & room existence. Leaves previous room (emits system leave msg + updates `room_users`), joins target room, emits `room_history`, broadcasts system join msg, `room_users`, `rooms_list`, and sends current `typing_update`. Ack: `{ ok, user?, roomId?, error? }`. |
| `create_room` | `{ name, description }` | Slugifies name (`[a-z0-9-_]`, max 24 chars), description max 80 chars, rejects duplicates, broadcasts updated `rooms_list`. Ack: `{ ok, room?, error? }`. |
| `send_message` | `{ content }` | Requires joined user, trims & caps at 2000 chars, stores in room history, clears sender's typing state, broadcasts `new_message` to room. Ack: `{ ok, message?, error? }`. |
| `typing_start` | _(none)_ | Adds user to `typingByRoom` and broadcasts `typing_update` to room. |
| `typing_stop` | _(none)_ | Removes user from `typingByRoom` and broadcasts `typing_update` to room. |
| `disconnect` | _(built-in)_ | Removes user, clears typing state, broadcasts system leave msg, `room_users`, and `rooms_list`. |

### Server → Client
- `rooms_list`: `RoomSummary[]` (broadcast globally on connect, join, create, disconnect)
- `room_history`: `{ roomId: string, messages: ChatMessage[] }` (sent to joining socket)
- `new_message`: `ChatMessage` (broadcast to room)
- `room_users`: `OnlineUser[]` (broadcast to room)
- `typing_update`: `string[]` (usernames currently typing in room)

---

## 5. What Is Already Implemented

- **Onboarding flow (`JoinScreen.tsx`):** Live connection badge, display name input with initials preview, 8 avatar colors, starting room selector with live user counts.
- **Multi-room chat (`ChatWorkspace.tsx`):** Switch between default rooms, create custom rooms inline with validation, auto-scroll to newest messages.
- **Real-time messaging:** Instant message delivery, own vs. other message bubble alignment, system join/leave pills, local-time timestamps, `Enter` to send / `Shift+Enter` for newline.
- **Presence & typing:** Live per-room online users list, live per-channel user count badges, debounced typing indicator (1.5s inactivity timeout) with animated dots.
- **Resilience:** Auto-reconnect via `socket.io-client` (`reconnectionAttempts: 10`, `reconnectionDelay: 1000`) and automatic room re-join on reconnect.
- **Responsive UI:** Collapsible slide-over drawers for channels (`< lg`) and online users (`< xl`).

---

## 6. Known Bugs & Edge Cases in Current Code

1. **Duplicate username collision in typing indicators:**
   - Multiple users can pick the same `username`. `typingByRoom` in `server.mjs` stores `Set<username>` instead of keying by `socket.id`, so one user stopping typing clears it for another with the same name. `ChatWorkspace.tsx` also filters `typingUsers` by `u !== username`.
2. **Silent failure on reconnect to a deleted/wiped custom room:**
   - In `src/app/page.tsx` (`onConnect`), auto-rejoin emits `join_room` without an ack callback. If the server restarted and a custom room no longer exists, the join silently fails and the client appears stuck in a dead room.
3. **Room switch lacks ack handling and typing cleanup:**
   - `handleSwitchRoom` in `src/app/page.tsx` emits `join_room` without handling ack errors, and `ChatWorkspace.tsx` does not clear its `typingTimeoutRef` / `isTypingRef` when `currentRoomId` changes.
4. **Broadcast inefficiency:**
   - `rooms_list` is broadcast to all connected sockets (`io.emit`) on every single join/leave/disconnect, which will not scale under high churn.
5. **No `server.mjs` TypeScript coverage:**
   - `server.mjs` is plain JS with JSDoc comments, so server-side types can drift from `src/types/chat.ts`.

---

## 7. What Is Missing for Production-Level Development

### A. Persistence & Data Layer
- **Database:** PostgreSQL (e.g., via Prisma or Drizzle) or similar for durable storage of users, rooms, memberships, and messages.
- **Message history pagination:** Cursor-based pagination (infinite scroll upward) instead of a fixed 100-message in-memory buffer.
- **Custom room lifecycle:** Ownership, permissions, editing, archiving/deletion, and private/invite-only rooms.

### B. Real-Time Scaling & Infrastructure
- **Horizontal scaling:** Socket.IO Redis adapter (`@socket.io/redis-adapter`) or Redis Pub/Sub so multiple server instances share room broadcasts and presence.
- **Presence store:** Move `users` and `typingByRoom` out of process memory into Redis (with TTLs to prevent stale presence on crashes).
- **Deployment architecture:** Because `server.mjs` is a custom Node server with persistent WebSockets, it cannot run on standard serverless platforms (like Vercel Functions) without either:
  - Hosting on a stateful Node container/VM (Docker, Fly.io, Railway, Render, ECS/GKE), **or**
  - Splitting the Socket.IO server into a dedicated backend service (or using a managed realtime service like Pusher/Ably/Supabase Realtime).
- **Graceful shutdown & health checks:** `/healthz` / `/readyz` HTTP endpoints and `SIGTERM`/`SIGINT` cleanup for open sockets and DB connections.

### C. Authentication, Authorization & Security
- **Real authentication:** NextAuth/Auth.js, Clerk, Lucia, or JWT/session cookies validated during the Socket.IO handshake (`io.use(...)` middleware) instead of trusting client-supplied `username` and `avatarColor`.
- **CORS lockdown:** `server.mjs` currently sets `cors: { origin: "*" }`; restrict to explicit allowed origins from env vars.
- **Rate limiting & abuse prevention:** Per-socket / per-user rate limits on `send_message`, `create_room`, `join_room`, and `typing_start` (e.g., `rate-limiter-flexible` + Redis).
- **Input validation & sanitization:** Strict schema validation (e.g., Zod) on all socket payloads, XSS-safe rendering if markdown/links are added, and moderation tools (mute/kick/ban, profanity/spam filtering).
- **Security headers & TLS:** Reverse proxy (Nginx/Cloudflare/ALB) with HTTPS/WSS, CSP headers, and secure cookies.

### D. Product / UX Features Expected in Production Chat
- **Direct Messages (DMs) & private channels**
- **Unread message counts, mentions (`@user`), and browser/push notifications**
- **Message actions:** Edit, delete, emoji reactions, replies/threads, read receipts, delivery status (optimistic UI + failed-send retry)
- **Rich content:** Markdown formatting, code blocks, link previews, and file/image uploads (S3/R2 presigned URLs + size/type validation)
- **Search:** Full-text search across messages and rooms
- **User profiles & session persistence:** Remember user identity/last room across page reloads

### E. Engineering Quality, Testing & Observability
- **Testing:** Unit tests (Vitest/Jest), Socket.IO integration tests, and E2E multi-client tests (Playwright).
- **Linting & formatting:** Proper ESLint config (`next lint`), Prettier, and pre-commit hooks.
- **CI/CD:** Automated typecheck, lint, test, and build pipeline.
- **Observability:** Structured logging (Pino), error tracking (Sentry), and metrics (active connections, message throughput, latency, error rates).
- **Documentation:** `README.md`, `.env.example`, and architecture/deployment docs.

---

## 8. Key Decisions to Discuss Before Building

1. **Hosting model:** Single containerized app (custom `server.mjs` on Fly.io / Railway / Docker) vs. decoupled frontend (Vercel) + standalone WebSocket backend?
2. **Database & ORM:** PostgreSQL + Prisma/Drizzle, Supabase, or MongoDB?
3. **Auth provider:** Auth.js (NextAuth), Clerk, Supabase Auth, or custom JWT/sessions?
4. **Target scale & scope:** Team/community chat (Slack/Discord-like) vs. lightweight embeddable chat? Which production features are Phase 1 vs. later?
