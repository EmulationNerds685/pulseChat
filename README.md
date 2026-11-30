# PulseChat

A real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL (Neon) + Prisma 7**, **Auth.js v5 (GitHub & Google OAuth)**, optional **Redis**, **TypeScript**, and **Tailwind CSS v4**.

- **Live Demo:** `https://<your-render-service>.onrender.com` *(replace with your deployed URL)*

---

## Implemented Features

- **Authentication:** GitHub and Google OAuth sign-in via Auth.js v5 with PostgreSQL database sessions (`allowDangerousEmailAccountLinking` disabled; clear `/auth/error` handling).
- **Rooms & Access Control:** Default seeded rooms (`#general`, `#tech`, `#design`, `#random`), custom public & private room creation, owner-only room edit and type-to-confirm deletion, and room filtering when more than 8 rooms exist.
- **Real-Time Messaging & History:** Socket.IO room messaging persisted in PostgreSQL, latest 50 messages on join, cursor-based upward infinite scroll (`load_more_history`) with scroll-position restoration, and `"Jump to latest"` pill when scrolled up.
- **Message Presentation:** 5-minute same-day message grouping, locale-aware date separators (`Today`, `Yesterday`, weekday, month+day), `text-3xl` borderless emoji-only rendering (1–3 emojis), safe fenced code blocks with Copy button & inline code (no `dangerouslySetInnerHTML`), `>1200`-char collapse toggle, hover/focus/touch Copy toolbar, and client-side system-message noise collapsing.
- **Presence & Status:** Live per-room online users list, throttled public `room_counts` broadcasts, `socket.id`-keyed typing indicators, and a slim `ConnectionBanner` (`Reconnecting…` → brief `"Back online"`).
- **Profile Customization:** Modal to update display name, switch between OAuth photo and 8-color initials (`User.avatarMode`), and persist across reloads.
- **Security & Scaling:** Shared Zod payload validation, per-socket rate limiting, `ALLOWED_ORIGINS` CORS enforcement (fails closed in production), CSP & HTTP security headers, optional Redis adapter/presence/rate-limiting, `/healthz` & `/readyz` probes, and graceful shutdown.
- **Accessibility:** WCAG 2.2 AA pass with skip link, roving-tabindex navigation, modal/drawer focus traps, reduced-motion & forced-colors support, and automated `axe-core` + token contrast tests.

---

## Tech Stack

- **Frontend:** Next.js 15 (`^15.1.0`), React 19 (`^19.0.0`), Tailwind CSS v4 (`^4.0.0`), `lucide-react`, `Inter` & `JetBrains Mono` (`next/font/google`)
- **Backend:** Custom Node.js HTTP + Socket.IO 4 (`^4.8.1`) server in TypeScript (`src/server/`)
- **Data & Auth:** PostgreSQL (Neon), Prisma 7 (`^7.10.1`, `@prisma/adapter-pg`), Auth.js v5 (`next-auth@5.0.0-beta.32`), Zod (`^3.25.76`)
- **Optional Scaling:** Redis (`ioredis` `^5.11.1`, `@socket.io/redis-adapter` `^8.3.0`), `rate-limiter-flexible` (`^7.4.0`)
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
| `npm test` | Runs all 15 Vitest test suites (116 tests) |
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

- **Testing:** `npm test` runs 15 Vitest suites (116 tests) covering Socket.IO events, auth/authorization, Zod/CORS/rate-limiting security, Prisma cursor pagination (when `DATABASE_URL_TEST` is set), React components, automated `axe-core` checks, and programmatic WCAG token contrast checks.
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

- **Step 8a:** Unread channel counts (`Membership.lastReadAt`) and `@mentions`
- **Step 8b:** Message edit, delete, emoji reactions, and threaded replies
- **Step 8c:** Rich Markdown formatting and file/image uploads
- **Step 8d:** Direct messages (DMs), private-room member invite UI, search, read receipts, moderation, and Playwright E2E tests

---

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and workflows.
- **License:** *(Add your license here, e.g. MIT — no `LICENSE` file is currently present in the repository.)*
