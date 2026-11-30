# PulseChat Architecture

> Last verified against commit `27e1101` (plus uncommitted UI-7 accessibility pass in working tree).

---

## 1. Request & Connection Lifecycle

### A. Page Load & OAuth Sign-In

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Next.js + Socket.IO Server
  participant A as Auth.js v5 (/api/auth)
  participant P as GitHub / Google OAuth
  participant DB as PostgreSQL (Neon)

  B->>S: GET /
  S-->>B: HTML + React client bundle (WorkspaceSkeleton while session loads)
  B->>A: GET /api/auth/session
  A->>DB: Lookup Session + User
  DB-->>A: null (unauthenticated)
  A-->>B: No session -> renders JoinScreen
  B->>A: signIn("github" | "google")
  A-->>B: Redirect to OAuth provider
  B->>P: Approve sign-in
  P-->>A: GET /api/auth/callback/{provider}?code=...
  A->>DB: Upsert User / Account, create Session row
  A-->>B: Set HTTP-only session cookie + redirect to /
```

### B. Socket.IO Handshake & Room Join

```mermaid
sequenceDiagram
  participant B as Browser (src/app/page.tsx)
  participant IO as Socket.IO Server (/api/socketio)
  participant DB as PostgreSQL (Neon)
  participant R as Redis / In-Memory Presence

  B->>IO: Connect (/api/socketio, withCredentials: true)
  IO->>DB: io.use() -> verify session cookie in Session table
  alt Invalid or expired cookie
    IO-->>B: connect_error("Unauthorized")
  else Valid session
    IO-->>B: connect + emit rooms_list
    B->>IO: emit join_room({ roomId }, ack)
    IO->>DB: Check room exists + canAccessRoom + update User.lastRoomId
    IO->>R: setUser(UserRecord) + join Socket.IO room
    IO->>DB: getRoomHistory(roomId, limit: 50)
    IO-->>B: emit room_history + typing_update + ack({ ok: true })
    IO->>DB: pushMessage("User joined #room")
    IO-->>B: io.to(roomId).emit new_message + room_users + throttled room_counts
  end
```

*(Note: `Membership.lastReadAt` exists in the Prisma schema for future Step 8a unread tracking, but no read-state / read-receipt socket event is implemented yet.)*

### C. Send Message

```mermaid
sequenceDiagram
  participant B as Browser
  participant IO as Socket.IO Server
  participant RL as Rate Limiter (Redis / Memory)
  participant DB as PostgreSQL (Neon)
  participant Room as Room Subscribers

  B->>IO: emit send_message({ content }, ack)
  IO->>RL: consume("send_message", socket.id) [10 / 10s]
  alt Rate limited
    IO-->>B: emit rate_limited + ack({ ok: false, error })
  else Allowed
    IO->>IO: Validate sendMessageSchema (Zod, 1..2000 chars)
    IO->>DB: canAccessRoom + pushMessage(roomId, draft)
    IO->>IO: clearTypingAndBroadcast(roomId, socket.id)
    IO-->>Room: io.to(roomId).emit new_message(savedMsg)
    IO-->>B: ack({ ok: true, message: savedMsg })
  end
```

### D. Disconnect & Reconnect

```mermaid
sequenceDiagram
  participant B as Browser
  participant IO as Socket.IO Server
  participant R as Presence Store

  IO--xB: Transport drops
  B->>B: ConnectionBanner shows "Reconnecting to server…" + composer disabled
  IO->>R: disconnect -> deleteUser + clearTyping + broadcast leave/room_users/room_counts
  B->>IO: Socket.IO auto-reconnect (up to 10 attempts, 1s delay)
  IO-->>B: connect
  B->>B: ConnectionBanner shows "Back online" (~2s)
  B->>IO: rejoinOnReconnect(currentRoomRef.current)
  alt Room still accessible
    IO-->>B: room_history + ack({ ok: true })
  else Room deleted or forbidden
    B->>IO: Fallback join_room("general") + NoticeBanner
  end
```

---

## 2. State Ownership

| State | Owner | Persistence / TTL | Notes |
| --- | --- | --- | --- |
| Users (`name`, `avatarColor`, `avatarMode`, `lastRoomId`), Accounts, Sessions | PostgreSQL (Neon) | Durable | Managed by Auth.js `@auth/prisma-adapter` and `PATCH /api/profile`. |
| Rooms (`slug`, `name`, `description`, `isPrivate`, `ownerId`) | PostgreSQL (Neon) | Durable | Seeded defaults (`general`, `tech`, `design`, `random`) + user-created rooms. |
| Memberships (`userId`, `roomId`, `role`, `lastReadAt`) | PostgreSQL (Neon) | Durable | Created automatically for room owners (`role: "owner"`). |
| Messages (`content`, `senderName`, `senderAvatarColor`, `type`, `createdAt`) | PostgreSQL (Neon) | Durable | Indexed on `(roomId, createdAt DESC)` for cursor pagination. |
| Online presence (`chat:socket:<id>`, `chat:room:<id>:sockets`) | Redis (`RedisPresenceStore`) or In-Memory | `90s` socket TTL (`180s` room set TTL) | Ephemeral; refreshed on `getUser()`. |
| Typing state (`chat:typing:<room>:<id>`) | Redis (`RedisPresenceStore`) or In-Memory | `5s` TTL | Keyed by `socket.id` to avoid duplicate-username collisions. |
| Rate limits (`chat:rl:<event>:*`) | Redis (`RedisChatRateLimiter`) or In-Memory | Per-event window (10s–60s) | Redis limiter uses `RateLimiterMemory` as an `insuranceLimiter`. |
| UI state (drafts, scroll position, modals, drawers, client-side system-message collapse) | Browser React state | Tab lifetime | Managed in `ChatWorkspace` and hooks in `src/hooks/`. |

---

## 3. Scaling Model (`@socket.io/redis-adapter`)

- **Single instance (`REDIS_URL` unset):** All Socket.IO rooms, presence, typing, and rate limits run in-process in Node.js memory; durable data stays in Neon PostgreSQL.
- **Multi-instance (`REDIS_URL` set):** `src/server/redis.ts` opens three `ioredis` connections (`client` for commands, `pubClient` + `subClient` for `@socket.io/redis-adapter`). Every `io.to(roomId).emit(...)` fans out across instances via Redis Pub/Sub, while presence, typing, and rate limits share Redis keys.
- **Transport affinity:** Socket.IO starts with HTTP long-polling and upgrades to WebSocket (`src/lib/socket.ts`). Multi-instance deployments require sticky sessions at the load balancer unless WebSocket-only transport is forced.

---

## 4. Failure Modes & Behavior

| Failure Mode | Observed App Behavior (Verified in Code) |
| --- | --- |
| **PostgreSQL (Neon) unreachable** | `GET /readyz` returns `503` (`checks.db: "error"`, 3s timeout). Auth.js sign-in and Socket.IO `io.use()` cookie checks fail; socket handlers catch errors and return `{ ok: false, error: "Internal server error." }`. |
| **Redis unreachable (when `REDIS_URL` is set)** | `GET /readyz` returns `503` (`checks.redis: "error"`, 3s timeout). `ioredis` logs errors and retries up to `maxRetriesPerRequest: 3`. `RedisChatRateLimiter` falls back to its in-memory `insuranceLimiter`; `RedisPresenceStore` operations throw and are caught by socket handlers; cross-instance Pub/Sub pauses until Redis recovers. |
| **Container restart / deploy** | Server catches `SIGTERM`/`SIGINT`, sets `isShuttingDown = true` (`/healthz` & `/readyz` return `503`), closes Socket.IO & HTTP server, disconnects Prisma & Redis (10s force-exit timeout). Clients see `ConnectionBanner` and auto-reconnect + rejoin via `rejoinOnReconnect`. |
| **Render free-tier sleep** | Inactivity spins down the container; active sockets disconnect and in-memory presence clears. Next HTTP request wakes the container; clients reconnect, rejoin their last room, and reload persisted messages from Neon. |

---

## 5. Architecture Decision Log (ADRs)

1. **PostgreSQL (Neon) + Prisma 7 (`@prisma/adapter-pg`):** Relational integrity for Auth.js sessions, room ownership/memberships, and indexed `(roomId, createdAt DESC)` cursor pagination, with pooled runtime connections (`DATABASE_URL`) and direct migration connections (`DIRECT_URL`).
2. **Auth.js v5 with Database Sessions (GitHub + Google):** Database-backed session tokens allow `src/server/auth.ts` to verify Socket.IO handshakes directly against PostgreSQL with immediate revocation on sign-out, without duplicating JWT logic.
3. **Render Docker Web Service over Vercel:** Socket.IO requires a long-lived stateful Node.js HTTP server (`src/server/index.ts`) for persistent WebSocket connections, which serverless platforms do not support natively.
4. **Optional Redis Adapter with In-Memory Fallback:** Keeps local development and single-instance hosting zero-config when `REDIS_URL` is unset, while allowing horizontal scaling by setting one environment variable.
5. **Client-Side Message Grouping & System-Message Noise Reduction:** Keeps server events and database rows simple and lossless while delivering grouped 5-minute bubbles, locale date separators, emoji-only rendering, safe code-block parsing, and collapsible join/leave bursts purely on the client.
