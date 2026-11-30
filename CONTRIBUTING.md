# Contributing to PulseChat

Thank you for contributing. Keep changes focused, typed, tested, and aligned with the design system.

---

## 1. Branches & Commits

- Create a short-lived feature/fix branch from `main` (e.g., `feat/unread-badges`, `fix/presence-avatar-mode`).
- Use clear Conventional Commit messages: `feat(ui): ...`, `fix(server): ...`, `docs: ...`, `test: ...`.
- Never commit `.env` files, real secrets, or database connection strings.

---

## 2. Running Checks Before Opening a PR

All four commands must pass (matching `.github/workflows/ci.yml`):

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

*(Note: `tests/prisma-store.test.ts` runs automatically when `DATABASE_URL_TEST` is set and skips otherwise. Accessibility checks live in `tests/a11y-axe.test.tsx` and `tests/a11y-contrast.test.ts`.)*

---

## 3. Adding a Socket.IO Event

1. **Types:** Add payload, ack, and event signatures to `ClientToServerEvents` / `ServerToClientEvents` in `src/types/chat.ts`.
2. **Validation:** Define a Zod schema in `src/types/schemas.ts` (reusing shared limits from `src/types/constants.ts`).
3. **Rate limit:** Add the event to `RateLimitedEvent` (`src/types/chat.ts`) and `DEFAULT_RATE_LIMITS` (`src/server/rateLimiter.ts`) if client-triggered.
4. **Server handler:** Implement the handler in `src/server/socket.ts` using `enforceRateLimit`, `safeParse`, and `canAccessRoom`/owner authorization checks.
5. **Tests:** Add integration tests in `tests/` using `tests/helpers/socketServer.ts`.
6. **Docs:** Update the Socket.IO event table in `CLAUDE.md` when asked.

---

## 4. Adding a UI Primitive

1. Build the component in `src/components/ui/` and export it from `src/components/ui/index.ts`.
2. Use **only** semantic tokens from `src/app/globals.css` (`bg-surface`, `text-text-muted`, `border-border`, `bg-accent`, etc.) — no hardcoded hex or zinc/indigo color classes.
3. Ensure keyboard accessibility, visible `:focus-visible` outlines, `prefers-reduced-motion` safety, and WCAG 2.2 AA contrast.
4. Add an example to `/dev/ui` (`src/app/dev/ui/UiShowcase.tsx`) and cover it in `tests/ui-primitives.test.tsx` and `tests/a11y-axe.test.tsx`.

---

## 5. Adding a Prisma Migration Safely

1. Make schema changes **strictly additive** (new nullable columns, new columns with `@default(...)`, or new tables/enums) so already-deployed instances keep working before redeploy.
2. Create the SQL migration under `prisma/migrations/<timestamp>_<name>/migration.sql` and run `npx prisma generate`.
3. In production, always run `npx prisma migrate deploy` against Neon **before** deploying the new container image (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).
