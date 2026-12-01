# Deployment & Operations Guide — PulseChat (Render)

PulseChat runs a custom Node.js HTTP + Socket.IO server (`dist/server/index.js --prod`) with persistent WebSocket connections. It is built via [Dockerfile](../Dockerfile) and deployed on **Render** as a Docker Web Service (stateful container hosting rather than serverless functions).

> **Note on dashboard settings:** Settings configured only in the Render, Neon, Upstash, GitHub, or Google dashboards are marked as manual settings and are not verifiable from this repository.

---

## 1. Production Environment Variables

Configure these environment variables in your Render service (**Environment** tab) before deploying:

| Variable | Required | Value / Placeholder | Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` | Set in `Dockerfile`; disables `/dev/*` routes (404) and dev CSP `'unsafe-eval'`. |
| `HOSTNAME` | Yes | `0.0.0.0` | Set in `Dockerfile`; binds all interfaces inside container. |
| `PORT` | Auto | `3000` (or Render-injected `PORT`) | `src/server/index.ts` reads `process.env.PORT`. |
| `NEXT_PUBLIC_APP_URL` | Recommended | `https://<your-service>.onrender.com` | Used as Next.js `metadataBase` for Open Graph / Twitter cards. |
| `ALLOWED_ORIGINS` | **Yes** | `https://<your-service>.onrender.com` | Comma-separated Socket.IO CORS allowlist. **Fails closed in production if unset.** |
| `DATABASE_URL` | **Yes** | `postgresql://user:pass@ep-pooler.../neondb?sslmode=require` | Neon **pooled** URL for runtime queries (`@prisma/adapter-pg`). |
| `DIRECT_URL` | **Yes** (migrations) | `postgresql://user:pass@ep-direct.../neondb?sslmode=require` | Neon **direct** (unpooled) URL used by `prisma migrate deploy` via `prisma.config.ts`. |
| `AUTH_SECRET` | **Yes** | `<32+ byte random string>` | Generate with `npx auth secret`. |
| `AUTH_TRUST_HOST` | **Yes** | `true` | Required behind Render's reverse proxy so Auth.js trusts `X-Forwarded-*` headers. |
| `AUTH_URL` | Recommended | `https://<your-service>.onrender.com` | Canonical origin for Auth.js callbacks. |
| `AUTH_GITHUB_ID` | **Yes** | `<github-oauth-client-id>` | GitHub OAuth App client ID. |
| `AUTH_GITHUB_SECRET` | **Yes** | `<github-oauth-client-secret>` | GitHub OAuth App client secret. |
| `AUTH_GOOGLE_ID` | **Yes** | `<google-oauth-client-id>` | Google OAuth 2.0 Web Client ID. |
| `AUTH_GOOGLE_SECRET` | **Yes** | `<google-oauth-client-secret>` | Google OAuth 2.0 Web Client secret. |
| `REDIS_URL` | Optional | `rediss://default:<pass>@<host>:<port>` | Required only when scaling to **2+ instances** (enables `@socket.io/redis-adapter`, shared presence, typing, rate limits, and distributed attachment cleanup lock). Leave unset on a single instance to use in-memory stores. |
| `R2_ACCOUNT_ID` | Optional (all 5 `R2_*` required together) | `<cloudflare-account-id>` | Cloudflare account ID for R2 S3 API endpoint (`https://<id>.r2.cloudflarestorage.com`, also added to CSP `connect-src`). |
| `R2_ACCESS_KEY_ID` | Optional | `<r2-access-key-id>` | Cloudflare R2 S3 API access key ID (scoped to the upload bucket). |
| `R2_SECRET_ACCESS_KEY` | Optional | `<r2-secret-access-key>` | Cloudflare R2 S3 API secret access key. |
| `R2_BUCKET` | Optional | `<r2-bucket-name>` | Target R2 bucket name. |
| `R2_PUBLIC_BASE_URL` | Optional | `https://media.example.com` | Public base URL for serving verified image attachments (origin added to CSP `img-src` and `connect-src`). When all `R2_*` vars are unset, upload UI is hidden automatically. |

---

## 2. OAuth Redirect URIs (Manual Dashboard Settings)

Configure both local and production URIs in your GitHub and Google dashboards:

### GitHub OAuth Apps (GitHub allows 1 callback URL per OAuth App — use separate Dev & Prod apps)
- **Local Dev:** `http://localhost:3000/api/auth/callback/github`
- **Production:** `https://<your-service>.onrender.com/api/auth/callback/github`

### Google Cloud Console (OAuth 2.0 Web Client — supports multiple URIs)
- **Authorized JavaScript origins:**
  - `http://localhost:3000`
  - `https://<your-service>.onrender.com`
- **Authorized redirect URIs:**
  - `http://localhost:3000/api/auth/callback/google`
  - `https://<your-service>.onrender.com/api/auth/callback/google`

### Cloudflare R2 Bucket CORS (Manual Dashboard Setting — Required Only If Image Uploads Are Enabled)
Configure CORS on your R2 bucket so browser direct presigned `PUT` uploads succeed:
```json
[
  {
    "AllowedOrigins": ["https://<your-service>.onrender.com", "http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 3. Step-by-Step Render Deployment

1. **Create Web Service:** In Render, create a new **Web Service** connected to your GitHub repository.
2. **Runtime:** Select **Docker** (Render detects `Dockerfile` in the repo root).
3. **Environment Variables:** Add all required variables from Section 1 in Render's **Environment** tab.
4. **Health Check Path (manual Render setting):** Set to `/readyz` (or `/healthz` for liveness-only).
5. **Apply Database Migrations & Seed (BEFORE first deploy or any schema deploy):**
   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```
   *(Run locally with `.env` pointing to Neon `DIRECT_URL`, or configure `npx prisma migrate deploy` as Render's Pre-Deploy Command on paid plans.)*
6. **Deploy:** Trigger deploy (or push to `main` if auto-deploy is enabled).

---

## 4. Database Migration & Rollback Procedure

### Safe Additive Deploy Order
1. Author an **additive, backward-compatible** migration (new nullable column, new column with `DEFAULT`, or new table/enum).
2. Run `npx prisma migrate deploy` against Neon **before** deploying the new container image.
   - *Why:* If Render deploys new code whose Prisma client selects a new column (e.g., `User.avatarMode`) before the migration runs, queries fail with `column does not exist` and Auth.js redirects sign-ins to `/auth/error?error=Configuration`.
3. Deploy the new container image on Render.

### Rollback Notes
- **App rollback:** Use Render's **Rollback** to redeploy the previous working image. Because migrations are additive, the older app continues working against the migrated database.
- **Schema rollback:** Prisma does not auto-generate down migrations. If a migration must be reverted, restore from a Neon point-in-time branch/snapshot or apply a manual forward compensating migration, then mark status with `npx prisma migrate resolve` if needed.

---

## 5. Health Checks, Logs & Free-Tier Sleep Behavior

- **`GET /healthz`** — Liveness probe. Returns `200 {"status":"ok"}` (`503 {"status":"shutting_down"}` during `SIGTERM`/`SIGINT` graceful shutdown). Also wired into `Dockerfile` `HEALTHCHECK`.
- **`GET /readyz`** — Readiness probe. Checks PostgreSQL (`SELECT 1`) and Redis (`PING`, if `REDIS_URL` is set) with a `3000ms` timeout per dependency. Returns `200 {"ok":true,"status":"ready","checks":{"db":"ok","redis":"ok"|"skipped"}}` or `503` if any configured dependency fails.
- **Logs:** View stdout/stderr in Render's **Logs** tab. The server logs backend mode on startup (`PrismaChatStateStore`, `Redis` vs. in-memory fallback), Redis client errors, Socket.IO handler errors, and graceful shutdown progress.
- **Render Free-Tier Sleep Behavior (manual platform behavior):**
  - Free-tier Render web services spin down after inactivity (~15 minutes) and cold-start on the next HTTP request (~30–60s).
  - When a service sleeps, all active WebSocket connections drop, and in-memory state (if `REDIS_URL` is unset) is cleared. Connected clients show `ConnectionBanner` (`Reconnecting to server…`) and automatically reconnect + rejoin their room (`rejoinOnReconnect`) once the container wakes up.

---

## 6. Multi-Instance Scaling Notes (When `REDIS_URL` Is Set)

If scaling beyond 1 instance:
- Set `REDIS_URL` to enable `@socket.io/redis-adapter`, `RedisPresenceStore`, and `RedisChatRateLimiter`.
- Socket.IO defaults to HTTP long-polling upgraded to WebSocket (`src/lib/socket.ts`), which requires **sticky sessions** on the load balancer across multiple instances; alternatively, force `transports: ["websocket"]` in `src/lib/socket.ts` if sticky sessions are unavailable (trade-off: no HTTP polling fallback behind restrictive proxies).

---

## 7. Rotating Secrets

- **`AUTH_SECRET`:** Generate a new secret (`npx auth secret`), update `AUTH_SECRET` in Render, and redeploy. Existing cookies signed with the old secret become invalid and users will be prompted to sign in again.
- **GitHub / Google OAuth secrets:** Generate a new client secret in GitHub / Google Cloud Console, update `AUTH_GITHUB_SECRET` or `AUTH_GOOGLE_SECRET` in Render, redeploy, verify sign-in, and revoke the old secret in the provider dashboard.

---

## 8. Post-Deploy Smoke Test Checklist

- [ ] `GET https://<your-service>.onrender.com/healthz` returns `200 {"status":"ok"}`.
- [ ] `GET https://<your-service>.onrender.com/readyz` returns `200` with `"db":"ok"`.
- [ ] `GET https://<your-service>.onrender.com/dev/ui` returns `404` (confirms `NODE_ENV=production`).
- [ ] Sign in with GitHub and Google succeeds and lands in `#general` (or last visited room).
- [ ] Sending a message appears immediately in a second signed-in browser tab and persists after page reload.
- [ ] Creating, editing, and deleting a private room works for the room owner.
- [ ] Updating profile display name and `avatarMode` persists after reload.
- [ ] Signing in with a second OAuth provider using the same email redirects to `/auth/error?error=OAuthAccountNotLinked` with a clear message.
