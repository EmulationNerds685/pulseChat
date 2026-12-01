# PulseChat

A real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL (Neon) + Prisma 7**, **Auth.js v5 (GitHub & Google OAuth)**, optional **Redis**, **TypeScript**, and **Tailwind CSS v4**.

- **Live Demo:** `https://<your-render-service>.onrender.com` *(replace with your deployed URL)*

---

## Implemented Features

- **Authentication:** GitHub and Google OAuth sign-in via Auth.js v5 with PostgreSQL database sessions (`allowDangerousEmailAccountLinking` disabled; clear `/auth/error` handling).
- **Rooms & Access Control:** Default seeded rooms (`#general`, `#tech`, `#design`, `#random`), custom public & private room creation, owner-only room edit and type-to-confirm deletion, and room filtering when more than 8 rooms exist.
- **Real-Time Messaging & History:** Socket.IO room messaging persisted in PostgreSQL, latest 50 messages on join, cursor-based upward infinite scroll (`load_more_history`), `"Jump to latest"` pill, and optimistic delivery status (`Sending…` / `Failed` + `Retry`) with idempotent `clientId`.
- **Unread Counts, `@mentions` & Read Receipts:** Per-room unread & `@mention` count badges (`99+` cap), `"Unread"` divider, `"Mark all as read"`, hidden-tab `(N)` document title prefix, `@mention` autocomplete & chips, reciprocal `"Seen by"` read receipts, and opt-in browser mention notifications.
- **Edit, Delete, Reactions & Replies:** Author-only inline message editing (`(edited)` tooltip), soft delete with confirmation dialog & room-owner moderation (`"This message was deleted"` tombstone), 8-emoji reactions with optimistic toggle & rollback, and quote-replies with click-to-jump highlight.
- **Safe Markdown & Image Uploads:** Sanitized GFM markdown (`react-markdown` + `remark-gfm` + `remark-breaks` + `rehype-sanitize`; bold, italic, strikethrough, inline/fenced code blocks with Copy, blockquotes, lists, autolinked safe URLs with hostname tooltip; raw HTML/images/tables/iframes disabled) plus collapsible composer formatting hint; optional Cloudflare R2 direct presigned image uploads (PNG/JPEG/WebP/GIF, 5 MB/file, 50 MB/day quota, magic-byte & dimension validation, drag-and-drop, clipboard paste, aspect-ratio grid, keyboard-navigable lightbox, and orphan cleanup).
- **Presence & Status:** Live per-room online users list (with `avatarMode` and server-side Redis presence heartbeat), throttled public `room_counts` broadcasts, `socket.id`-keyed typing indicators, and a slim `ConnectionBanner`.
- **Profile Customization:** Modal to update display name, OAuth photo vs. 8-color initials (`User.avatarMode`), `Send read receipts` toggle, and mention notification preference.
- **Security & Scaling:** Shared Zod payload validation, per-socket rate limiting, `ALLOWED_ORIGINS` CORS enforcement (fails closed in production), CSP & HTTP security headers, optional Redis adapter/presence/rate-limiting, `/healthz` & `/readyz` probes, and graceful shutdown.
- **Accessibility:** WCAG 2.2 AA pass with skip link, roving-tabindex navigation, modal/drawer focus traps, reduced-motion & forced-colors support, and automated `axe-core` + token contrast tests.

---

## Tech Stack

- **Frontend:** Next.js 15 (`^15.1.0`), React 19 (`^19.0.0`), Tailwind CSS v4 (`^4.0.0`), `lucide-react`, `react-markdown` + `remark-gfm` + `remark-breaks` + `rehype-sanitize`, `Inter` & `JetBrains Mono`
- **Backend:** Custom Node.js HTTP + Socket.IO 4 (`^4.8.1`) server in TypeScript (`src/server/`)
- **Data & Auth:** PostgreSQL (Neon), Prisma 7 (`^7.10.1`, `@prisma/adapter-pg`), Auth.js v5 (`next-auth@5.0.0-beta.32`), Zod (`^3.25.76`)
- **Optional Scaling & Storage:** Redis (`ioredis` `^5.11.1`, `@socket.io/redis-adapter` `^8.3.0`), `rate-limiter-flexible` (`^7.4.0`), Cloudflare R2 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)
- **Testing:** Vitest (`^3.2.7`), React Testing Library (`^16.3.3`), `vitest-axe` / `axe-core`

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js App Router + Socket.IO Client)"]
  OAuth["GitHub / Google OAuth"]
  Server["Node.js Server (Next.js + Socket.IO /api/socketio)"]
  Postgres["PostgreSQL (Neon via Prisma 7)"]
  Redis["Redis (Optional: Pub/Sub Adapter, Presence, Typing, Rate Limits)"]

  Browser -- "HTTP / Auth.js OAuth" --> Server
  Server -- "OAuth 2.0" --> OAuth
  Browser <-- "WebSocket / Polling (Session Cookie)" --> Server
  Server -- "Users, Sessions, Rooms, Messages" --> Postgres
  Server -. "Optional when REDIS_URL is set" .-> Redis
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
| `npm test` | Runs all 23 Vitest test suites (160 tests) |
| `npm run db:generate` | Generates `@prisma/client` |
| `npm run db:seed` | Seeds default rooms (`general`, `tech`, `design`, `random`) |

---

## Project Structure

```text
prisma/               # Prisma schema, SQL migrations, seed script
src/
  auth.ts             # Auth.js v5 config (GitHub + Google, PrismaAdapter)
  app/                # App Router pages, API routes, OG image, icon, dev fixtures
  components/         # Shared auth screens, ui/ primitives, chat/ workspace components
  hooks/              # useMessageScroll, useTypingEmitter, useDrawers, useRoomActions
  lib/                # Socket singleton, grouping, code/emoji parsing, system-msg transform, slug util
  server/             # Custom HTTP server, Socket.IO handlers, Prisma/Redis/presence/rate-limit stores
  types/              # Shared TypeScript interfaces, Zod schemas, constants
docs/                 # ARCHITECTURE.md, DEPLOYMENT.md
tests/                # Socket, auth, security, Prisma, component, axe, and contrast tests
```

---

## Deployment

PulseChat runs as a stateful Node.js container (`Dockerfile`) and is deployed on **Render** (not serverless functions, because of persistent Socket.IO connections). Always apply additive Prisma migrations (`npx prisma migrate deploy`) **before** deploying code that references new columns.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete Render setup, production env vars, OAuth redirect URIs, health checks, secret rotation, and smoke-test checklist.

---

## Testing, Security & Accessibility

- **Testing:** `npm test` runs 23 Vitest suites (160 tests) covering Socket.IO events, auth/authorization, Zod/CORS/rate-limiting security, presence heartbeat, Steps 8a–8c (read state, unreads, mentions, edit/delete, reactions, quote-replies, XSS markdown corpus, mocked R2 uploads), Prisma cursor pagination (when `DATABASE_URL_TEST` is set), React components, automated `axe-core` checks, and programmatic WCAG token contrast checks.
- **Security:** `ALLOWED_ORIGINS` CORS allowlist (fails closed in production), CSP & security headers (`next.config.mjs`), server-side session verification on Socket.IO handshake, Zod validation on every event, per-socket rate limiting, and plain-text/React-node message rendering (no `dangerouslySetInnerHTML`).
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

- **Step 8d:** Direct messages (DMs), private-room member invite UI, full-text search, additional moderation tools, and Playwright E2E tests

---

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and workflows.
- **License:** *(Add your license here, e.g. MIT — no `LICENSE` file is currently present in the repository.)*
