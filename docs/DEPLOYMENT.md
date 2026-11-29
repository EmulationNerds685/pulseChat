# Deployment Guide — PulseChat

PulseChat runs a custom Node.js HTTP + Socket.IO server (`dist/server/index.js`) with persistent WebSocket connections. Deploy it on a stateful container platform such as **Fly.io** or **Railway** (not serverless functions).

---

## Required Environment Variables

Configure these secrets in your hosting provider before deploying:

| Variable | Description |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOSTNAME` | `0.0.0.0` (default in Docker) |
| `PORT` | `3000` (or platform-assigned port) |
| `ALLOWED_ORIGINS` | Comma-separated public origin(s), e.g. `https://chat.example.com` (**required**; fails closed if unset in production) |
| `DATABASE_URL` | Neon PostgreSQL **pooled** connection string |
| `DIRECT_URL` | Neon PostgreSQL **direct** (unpooled) connection string (for Prisma migrations) |
| `REDIS_URL` | Redis connection string (`redis://...` or `rediss://...` for Upstash / Fly Redis). Required when running **>1 instance** for Socket.IO pub/sub, shared presence/typing, and shared rate limits. |
| `AUTH_SECRET` | Random secret (`npx auth secret`) |
| `AUTH_TRUST_HOST` | `true` (recommended behind Fly.io / Railway reverse proxies) |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | GitHub OAuth App credentials (callback: `https://<your-domain>/api/auth/callback/github`) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth credentials (callback: `https://<your-domain>/api/auth/callback/google`) |

---

## Health & Readiness Probes

- **Liveness:** `GET /healthz` → `200 {"status":"ok"}` (`503` while shutting down).
- **Readiness:** `GET /readyz` → verifies PostgreSQL (`SELECT 1`) and Redis (`PING`) when configured; returns `200 {"status":"ready","checks":{"db":"ok","redis":"ok"}}` or `503` if any configured dependency is unreachable.

---

## Sticky Sessions & WebSocket Transport Notes (Multi-Instance Scaling)

When scaling to **2+ instances** with `REDIS_URL` configured:

1. **Cross-instance broadcasts:** `@socket.io/redis-adapter` syncs room events across all nodes via Redis Pub/Sub. Presence, typing indicators (TTL-backed), and rate limits are also shared in Redis.
2. **Sticky sessions vs. WebSocket-only transport:**
   - By default, Socket.IO starts with HTTP long-polling and upgrades to WebSocket. Because HTTP long-polling sends multiple HTTP requests for one logical session, **multiple instances require sticky sessions** (session affinity) at the load balancer—otherwise polling requests hit different instances and fail with `400 Session ID unknown`.
   - **Option A (Recommended on Fly.io / ALB / Nginx):** Enable sticky sessions (cookie-based affinity) on your load balancer.
   - **Option B (No sticky sessions needed):** Force WebSocket-only transport in `src/lib/socket.ts` (`transports: ["websocket"]`). Since a WebSocket is a single persistent TCP connection, it stays pinned to one instance without cookie affinity (trade-off: corporate proxies that block WebSockets cannot fall back to HTTP polling).

---

## Deploying to Fly.io

1. Install `flyctl` and initialize the app:
   ```bash
   fly launch --no-deploy
   ```
2. Set secrets:
   ```bash
   fly secrets set \
     ALLOWED_ORIGINS="https://your-app.fly.dev" \
     DATABASE_URL="..." \
     DIRECT_URL="..." \
     REDIS_URL="..." \
     AUTH_SECRET="..." \
     AUTH_TRUST_HOST="true" \
     AUTH_GITHUB_ID="..." \
     AUTH_GITHUB_SECRET="..." \
     AUTH_GOOGLE_ID="..." \
     AUTH_GOOGLE_SECRET="..."
   ```
3. Configure `fly.toml`:
   ```toml
   app = "pulsechat"
   primary_region = "iad"

   [build]
     dockerfile = "Dockerfile"

   [http_service]
     internal_port = 3000
     force_https = true
     auto_stop_machines = "off"
     auto_start_machines = true
     min_machines_running = 1

     [[http_service.checks]]
       grace_period = "15s"
       interval = "30s"
       method = "GET"
       path = "/readyz"
       timeout = "5s"
   ```
4. Apply database migrations against Neon before (or during) deploy:
   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   fly deploy
   ```
5. To scale horizontally (`fly scale count 2`), make sure `REDIS_URL` is set and either enable sticky sessions or configure WebSocket-only transport.

---

## Deploying to Railway

1. Create a new Railway project from this GitHub repository (Railway automatically detects `Dockerfile`).
2. Add a managed **Redis** plugin in Railway (or connect Upstash Redis) and wire `REDIS_URL`.
3. Add all required environment variables from the table above in Railway's **Variables** tab.
4. Set the **Healthcheck Path** in Railway service settings to `/readyz`.
5. Run `npx prisma migrate deploy` (via Railway CLI or a pre-deploy command) and deploy.
