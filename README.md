# PulseChat

A real-time, multi-room web chat application built with **Next.js 15 (App Router)**, **React 19**, **Socket.IO**, **PostgreSQL + Prisma 7**, **TypeScript**, and **Tailwind CSS v4**.

## Features

- Multi-room real-time messaging with default channels (`#general`, `#tech`, `#design`, `#random`) and custom room creation
- PostgreSQL persistence for rooms and messages via Prisma 7 (`@prisma/adapter-pg`), with Auth.js-compatible `User` / `Account` / `Session` / `VerificationToken` models ready for Step 6
- Cursor-based message history pagination (latest 50 messages on join + `load_more_history` infinite scroll upward with scroll-position preservation)
- Live online user presence per room, throttled `room_counts` updates, and socket-ID-keyed typing indicators
- Shared Zod payload validation, per-socket rate limiting (`rate-limiter-flexible`), `ALLOWED_ORIGINS` CORS enforcement, and HTTP security headers
- Health check endpoint (`GET /healthz`) and graceful `SIGTERM`/`SIGINT` shutdown

## Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env` (or fill in the existing `.env`) with your Neon PostgreSQL and OAuth credentials:
   - `DATABASE_URL` — Neon **pooled** connection string (used at runtime via `@prisma/adapter-pg`)
   - `DIRECT_URL` — Neon **direct** (unpooled) connection string (used by Prisma CLI for migrations via `prisma.config.ts`)
   - `DATABASE_URL_TEST` — Optional separate Neon branch for Prisma integration tests
   - `ALLOWED_ORIGINS` — Comma-separated allowed CORS origins (required in production; fails closed if unset)
   - `AUTH_SECRET` — Random secret generated via `npx auth secret`
   - `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` — GitHub OAuth App credentials (callback URL: `<origin>/api/auth/callback/github`)
   - `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` — Google OAuth 2.0 credentials from Google Cloud Console (authorized redirect URI: `<origin>/api/auth/callback/google`)

   > **Account linking note:** By default (`allowDangerousEmailAccountLinking: false`), if you sign in with GitHub and later attempt to sign in with Google using the same email address, Auth.js blocks the sign-in (`OAuthAccountNotLinked`) and displays a clear notice on `/auth/error` prompting you to use your original provider.

3. **Generate Prisma Client, apply migrations, and seed default rooms:**

   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npx prisma db seed
   ```

4. **Run the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser. If `DATABASE_URL` is not set, the server falls back to the in-memory store for local development.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Starts the TypeScript server via `tsx src/server/index.ts` in dev mode |
| `npm run build` | Builds the Next.js app and compiles `src/server/` into `dist/` |
| `npm start` | Runs the compiled production server (`node dist/server/index.js --prod`) |
| `npm run lint` | Runs ESLint via `next lint` |
| `npm test` | Runs Vitest unit & Socket.IO integration tests (plus Prisma DB tests when `DATABASE_URL_TEST` is set) |
| `npx tsc --noEmit` | Runs TypeScript type checking |
| `npm run db:generate` | Generates `@prisma/client` from `prisma/schema.prisma` |
| `npm run db:seed` | Seeds the 4 default rooms (`general`, `tech`, `design`, `random`) |

## Architecture Summary

- **`src/server/index.ts`** — Custom Node.js HTTP server handling `GET /healthz`, attaching Socket.IO at `/api/socketio`, delegating HTTP requests to Next.js, and handling graceful shutdown (including `prisma.$disconnect()`).
- **`src/server/socket.ts`** — Typed Socket.IO event handlers with Zod validation, per-socket rate limiting, cursor-based history loading (`load_more_history`), and throttled `room_counts` broadcasts.
- **`src/server/state.ts` & `src/server/prismaState.ts`** — `ChatStateStore` interface with both `InMemoryChatStateStore` and `PrismaChatStateStore` (rooms & messages persisted in PostgreSQL; active presence & typing kept in memory for now).
- **`src/server/db.ts`** — Singleton `PrismaClient` configured with `@prisma/adapter-pg` using pooled `DATABASE_URL`.
- **`src/types/chat.ts` & `src/types/schemas.ts`** — Single source of truth for shared TypeScript interfaces, Socket.IO event maps, and Zod validation schemas.
- **`src/app/page.tsx` & `src/components/`** — Next.js client workspace with `JoinScreen` and `ChatWorkspace` (infinite scroll upward with scroll-position preservation).
