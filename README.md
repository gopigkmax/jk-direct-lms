# Client App Template

A reusable starter for client-facing **internal tooling**, built to be iterated
on inside a **MetaBuilder** build session. Standardized so every client app is
the same shape: **Next.js (App Router) + Prisma 7/Neon + Clerk + Tailwind/shadcn,
single deployable on Railway, domain-driven layering.**

For the durable architecture and the rules about which layer to put a change in,
read **[AGENTS.md](./AGENTS.md)** — that's the source of truth for how this repo
is organized.

## Make it yours (new client app)

1. **Use this template** on GitHub → create the new repo, then clone it.
2. **Rebrand** in one place: `src/app-config.ts` (name, colour, start page) and
   `public/brand/mark.svg` (the logo glyph). Then `npm run gen:pwa-assets` to
   regenerate the icons + iOS launch images, and set `name` in `package.json`.
3. **Provision services** and fill `.env` (copy from `.env.example`):
   - **Neon** — create a project; set `DATABASE_URL` (pooled) + `DIRECT_URL` (unpooled).
     `DIRECT_URL` is optional — leave it unset in MetaBuilder builder envs, where the
     preview database swaps `DATABASE_URL` per session and everything falls back to it.
   - **Clerk** — create an instance; set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY`.
   - Set `SUPER_ADMIN_EMAILS` to your own email so you are the first admin.
   - (optional, each OFF until set) file storage, AI, push notifications,
     MetaBuilder chat, Control Plane — see `.env.example`. The landing page shows
     which are wired.
4. `npm install` (runs `prisma generate`).
5. **Replace the example domain:** delete `src/modules/example/`, the `Record`
   model in `prisma/schema.prisma`, and the `example` page/route. Model your real
   domain the same way. Run `npm run db:migrate`.
6. `npm run dev` → http://localhost:3000
7. **Deploy:** create a Railway service from the repo. Set the env vars. Railway
   builds, runs `prisma migrate deploy` (pre-deploy), then `npm run start`.

## Stack

| Concern    | Choice                                             |
| ---------- | -------------------------------------------------- |
| Framework  | Next.js (App Router), React 19, TypeScript strict  |
| Database   | Postgres (Neon) + Prisma 7 (driver adapter)        |
| Auth       | Clerk (identity) + invite-only RBAC (`src/modules/access`) |
| UI         | Tailwind v4 + shadcn/ui                            |
| Config     | `@t3-oss/env-nextjs` (typed env, fail-fast)        |
| Tests      | Vitest (pure unit + DB-gated integration)          |
| CI/CD      | GitHub Actions on PRs (typecheck/lint/migrations+drift/test/build) → Railway |
| Build-loop | MetaBuilder chat widget + optional Control Plane   |

## Included (all optional features stay off until configured)

| Feature | Where | Turn on with |
| --- | --- | --- |
| Invite-only access, client-defined roles, `/admin` | `src/modules/access` | `SUPER_ADMIN_EMAILS` |
| Audit log (explicit `recordActivity`), `/admin/activity` | `src/modules/activity` | always on |
| Installable app (PWA): manifest, offline page, update banner, install hint, iOS splash | `src/modules/pwa`, `src/components/pwa` | always on (rebrand via `src/app-config.ts`) |
| Push notifications + MetaBuilder ticket notifications | `src/modules/push` | `VAPID_*`, `METABUILDER_NOTIFY_SECRET` |
| File storage (any S3-compatible bucket, presigned upload/download) | `src/modules/storage` | `S3_*` |
| AI (OpenAI: text, typed objects, reading PDFs/images) + per-call usage metering | `src/modules/ai` | `OPENAI_API_KEY` |
| MetaBuilder in-app chat | `src/components/metabuilder-chat.tsx` | `NEXT_PUBLIC_METABUILDER_BUILDER_ID` |

## Commands

```bash
npm run dev          # local dev (port 3000)
npm run build        # production build
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm test             # unit tests (no DB needed)
npm run test:db      # + integration tests (needs Postgres; RUN_DB_TESTS=1)
npm run db:migrate   # create + apply a migration (dev)
npm run db:deploy    # apply migrations (deploy / CI)
npm run db:studio    # Prisma Studio
```

The `src/modules/example/` slice is a working reference (domain → application →
infrastructure → API → UI). Read it once, then delete it.

## Staying in sync with the template

Each client app is its own isolated repo (own Neon, own Clerk, own Railway).
**In practice the template is birth-state:** a new app gets everything here at
creation, and existing apps take improvements as deliberate one-off ports.

`.github/workflows/template-sync.yml` can open a PR with template updates in a
client repo (it needs a `TEMPLATE_SYNC_TOKEN` secret to read this private repo),
with `.templatesyncignore` listing the app-owned paths it must not touch. But
features mostly live in `src/modules/**` (app-owned, never synced) and client
apps diverge quickly, so treat sync PRs as suggestions to review, not a
distribution channel.

## Testing the app boots (not just compiles)

- **`.github/workflows/ci.yml`** — one job on every PR: typecheck, lint,
  migrations + drift guard against an ephemeral Postgres, all tests, build.
- **`.github/workflows/e2e.yml`** — boots the app against a **fresh, isolated
  Neon branch created per run** (migrate → `next start` → probe `/api/health` →
  delete the branch). Dormant unless the repo variable `RUN_E2E=true` and these
  secrets are set: `NEON_API_KEY`, `NEON_PROJECT_ID`,
  `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`.

The **canary client** (a permanent throwaway client generated from this template)
is where template changes are proven live first — your blast-radius shield
before they reach real clients.
