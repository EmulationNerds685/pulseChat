# PulseChat

A real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL (Neon) + Prisma 7**, **Auth.js v5 (GitHub & Google OAuth)**, optional **Redis**, **TypeScript**, and **Tailwind CSS v4**.

- **Live Demo:** `https://<your-render-service>.onrender.com` *(replace with your deployed URL)*

---

## Implemented Features

- **Authentication:** GitHub and Google OAuth sign-in via Auth.js v5 with PostgreSQL database sessions (`allowDangerousEmailAccountLinking` disabled; clear `/auth/error` handling).
- **Rooms, Direct Messages & Access Control:** Default seeded rooms (`#general`, `#tech`, `#design`, `#random`), custom public & private room creation, owner-only room edit and type-to-confirm deletion, room filtering when more than 8 rooms exist, and **1:1 Direct Messages (Step 8d)** reusing existing room machinery (unreads, read receipts, delivery status, reactions, edit/delete, replies, markdown, uploads), shared-room user search, per-user `"Hide conversation"` (reappears automatically on new message), and peer online/offline presence dots (visible to DM peers regardless of the `readReceipts` setting).
- **Real-Time Messaging & History:** Socket.IO room messaging persisted in PostgreSQL, latest 50 messages on join, cursor-based upward infinite scroll (`load_more_history`), `"Jump to latest"` pill, and optimistic delivery status (`Sending…` / `Failed` + `Retry`) with idempotent `clientId`.
- **Unread Counts, `@mentions` & Read Receipts:** Per-room unread & `@mention` count badges (`99+` cap), `"Unread"` divider, `"Mark all as read"`, hidden-tab `(N)` document title prefix, `@mention` autocomplete & chips, reciprocal `"Seen by"` read receipts, and opt-in browser mention notifications.
- **Edit, Delete, Reactions & Replies:** Author-only inline message editing (`(edited)` tooltip), soft delete with confirmation dialog & room-owner moderation (`"This message was deleted"` tombstone), 8-emoji reactions with optimistic toggle & rollback, and quote-replies with click-to-jump highlight.
- **Safe Markdown & Image Uploads:** Sanitized GFM markdown (`react-markdown` + `remark-gfm` + `remark-breaks` + `rehype-sanitize`; bold, italic, strikethrough, inline/fenced code blocks with Copy, blockquotes, lists, autolinked safe URLs with hostname tooltip; raw HTML/images/tables/iframes disabled) plus collapsible composer formatting hint; optional pluggable image uploads via **Cloudinary** or **Cloudflare R2** (PNG/JPEG/WebP/GIF, 5 MB/file, 50 MB/day quota, server-side verification, drag-and-drop, clipboard paste, access-controlled `/api/attachments/[id]` delivery — 302 signed URL for public rooms, server-streamed for private rooms and DMs, aspect-ratio grid, keyboard-navigable lightbox, and orphan cleanup).
- **Presence & Status:** Live per-room online users list (with `avatarMode` and server-side Redis presence heartbeat), throttled public `room_counts` broadcasts, `socket.id`-keyed typing indicators, and a slim `ConnectionBanner`.
- **Profile Customization:** Modal to update display name, OAuth photo vs. 8-color initials (`User.avatarMode`), `Send read receipts` toggle, and mention notification preference.
- **Security & Scaling:** Shared Zod payload validation, per-socket rate limiting, `ALLOWED_ORIGINS` CORS enforcement (fails closed in production), CSP & HTTP security headers, optional Redis adapter/presence/rate-limiting, `/healthz` & `/readyz` probes, and graceful shutdown.
- **Accessibility:** WCAG 2.2 AA pass with skip link, roving-tabindex navigation, modal/drawer focus traps, reduced-motion & forced-colors support, and automated `axe-core` + token contrast tests.

---

## Tech Stack

- **Frontend:** Next.js 15 (`^15.1.0`), React 19 (`^19.0.0`), Tailwind CSS v4 (`^4.0.0`), `lucide-react`, `react-markdown` + `remark-gfm` + `remark-breaks` + `rehype-sanitize`, `Inter` & `JetBrains Mono`
- **Backend:** Custom Node.js HTTP + Socket.IO 4 (`^4.8.1`) server in TypeScript (`src/server/`)
- **Data & Auth:** PostgreSQL (Neon), Prisma 7 (`^7.10.1`, `@prisma/adapter-pg`), Auth.js v5 (`next-auth@5.0.0-beta.32`), Zod (`^3.25.76`)
- **Optional Scaling & Storage:** Redis (`ioredis` `^5.11.1`, `@socket.io/redis-adapter` `^8.3.0`), `rate-limiter-flexible` (`^7.4.0`), Cloudinary (signed uploads + Admin API) or Cloudflare R2 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)
- **Testing:** Vitest (`^3.2.7`), React Testing Library (`^16.3.3`), `vitest-axe` / `axe-core`

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js App Router + Socket.IO Client)"]
  OAuth["GitHub / Google OAuth"]
  Server["Node.js Server (Next.js + Socket.IO /api/socketio + /api/attachments/[id])"]
  Postgres["PostgreSQL (Neon via Prisma 7)"]
  Redis["Redis (Optional: Pub/Sub Adapter, Presence, Typing, Rate Limits)"]
  Storage["Object Storage (Optional: Cloudinary or Cloudflare R2)"]

  Browser -- "HTTP / Auth.js OAuth" --> Server
  Server -- "OAuth 2.0" --> OAuth
  Browser <-- "WebSocket / Polling (Session Cookie)" --> Server
  Browser -- "Signed direct upload (POST / PUT)" --> Storage
  Browser -- "GET /api/attachments/[id] (302 public / streamed private & DM)" --> Server
  Server -- "Users, Sessions, Rooms, Messages, Attachments" --> Postgres
  Server -. "Optional when REDIS_URL is set" .-> Redis
  Server -. "Verify, sign delivery URL, stream, delete" .-> Storage
```

For sequence diagrams, state ownership, failure modes, and ADRs, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Local Setup

### Prerequisites
- Node.js 22+ and npm
- A PostgreSQL database (e.g., [Neon](https://neon.tech))
- GitHub and/or Google OAuth credentials
- *(Optional)* Redis instance for multi-instance testing

### Steps

1. **Clone and install:**
   ```bash
   git clone <your-repo-url>
   cd nextjs-realtime-chat
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   Generate `AUTH_SECRET`:
   ```bash
   npx auth secret
   ```

   **Image storage (optional):** Leave both providers unset to hide the upload UI automatically (`server_config.uploadsEnabled = false`).
   - **Cloudinary (recommended):** Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (all 3 required together).
   - **Cloudflare R2 (alternative):** Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and `R2_PUBLIC_BASE_URL` (all 5 required together).
   - If both are configured, set `STORAGE_PROVIDER=cloudinary` or `STORAGE_PROVIDER=r2` to choose explicitly (defaults to Cloudinary when unset).

3. **Configure OAuth apps (local development):**
   - **GitHub OAuth App:**
     - Homepage URL: `http://localhost:3000`
     - Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
   - **Google OAuth 2.0 Web Client:**
     - Authorized JavaScript origin: `http://localhost:3000`
     - Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`

4. **Generate Prisma client, apply migrations, and seed default rooms:**
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npx prisma db seed
   ```

5. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. Dev-only UI fixtures are also available at `/dev/ui`, `/dev/chat`, `/dev/shell`, and `/dev/states` (all return 404 in production).

6. **Run checks & tests:**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm test
   npm run build
   ```

---

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Runs `tsx src/server/index.ts` (Next.js dev + Socket.IO) |
| `npm run build` | Builds Next.js (`.next/`) and compiles `src/server/` to `dist/` |
| `npm run build:server` | Compiles `src/server/` via `tsc -p tsconfig.server.json` |
| `npm start` | Starts production server (`node dist/server/index.js --prod`) |
| `npm run lint` | Runs ESLint (`next lint`) |
| `npm test` | Runs the full Vitest test suite (run `npm test` for current totals) |
| `npm run db:generate` | Generates `@prisma/client` |
| `npm run db:seed` | Seeds default rooms (`general`, `tech`, `design`, `random`) |

---

## Project Structure

```text
prisma/               # Prisma schema, SQL migrations, seed script
src/
  auth.ts             # Auth.js v5 config (GitHub + Google, PrismaAdapter)
  app/                # App Router pages, API routes (/api/auth, /api/profile, /api/attachments/[id]), OG image, icon, dev fixtures
  components/         # Shared auth screens, ui/ primitives, chat/ workspace components (DmList, NewDmModal, MarkdownContent, MessageAttachments, ImageLightbox, SeenByIndicator, etc.)
  hooks/              # useMessageScroll, useReadReceipts, useImageUploads, useTypingEmitter, useDrawers, useRoomActions
  lib/                # Socket singleton, grouping, safe markdown/link helpers, seenBy, system-msg transform, slug util
  server/             # Custom HTTP server, Socket.IO handlers, Prisma/Redis/presence/rate-limit stores, csp.ts, attachmentDelivery.ts, attachmentCleanup.ts
    storage/          # Pluggable StorageProvider abstraction (types.ts, index.ts, cloudinaryProvider.ts, r2Provider.ts)
  types/              # Shared TypeScript interfaces, Zod schemas, constants
docs/                 # ARCHITECTURE.md, DEPLOYMENT.md
tests/                # Socket, auth, security, Prisma, Steps 8a–8d, component, axe, and contrast tests
```

---

## Deployment

PulseChat runs as a stateful Node.js container (`Dockerfile`) and is deployed on **Render** (not serverless functions, because of persistent Socket.IO connections). Always apply additive Prisma migrations (`npx prisma migrate deploy`) **before** deploying code that references new columns.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete Render setup, production env vars, OAuth redirect URIs, health checks, secret rotation, and smoke-test checklist.

---

## Testing, Security & Accessibility

- **Testing:** Run `npm test` to execute the full Vitest suite covering Socket.IO events, auth/authorization, Zod/CORS/rate-limiting security, presence heartbeat, Steps 8a–8d (read state, unreads, mentions, edit/delete, reactions, quote-replies, XSS markdown corpus, mocked R2 & Cloudinary uploads/delivery, 1:1 direct messages & shared-store presence), Prisma cursor pagination (when `DATABASE_URL_TEST` is set), React components, automated `axe-core` checks, and programmatic WCAG token contrast checks.
- **Security:** `ALLOWED_ORIGINS` CORS allowlist (fails closed in production), runtime CSP (`src/server/index.ts`) & security headers (`next.config.mjs`), server-side session verification on Socket.IO handshake, Zod validation on every event, per-socket rate limiting, and plain-text/React-node message rendering (no `dangerouslySetInnerHTML`).
- **Accessibility:** Targets WCAG 2.2 AA. See [ACCESSIBILITY.md](ACCESSIBILITY.md) for coverage, commands, manual checklist, and known gaps.

---

## Screenshots

*(Screenshots will be added later under `docs/screenshots/`.)*

- `docs/screenshots/signin-desktop.png` — Desktop sign-in with live preview pane
- `docs/screenshots/workspace-desktop.png` — 3-column chat workspace
- `docs/screenshots/workspace-mobile-drawer.png` — Mobile channel drawer
- `docs/screenshots/modals-profile.png` — Profile settings modal

---

## Roadmap (Not Yet Implemented)

- Private-room member invite UI, full-text search, additional moderation tools, and Playwright E2E tests

---

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and workflows.
- **License:** *(Add your license here, e.g. MIT — no `LICENSE` file is currently present in the repository.)*
