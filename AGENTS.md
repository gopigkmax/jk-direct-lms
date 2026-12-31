# AGENTS.md — Client App

Guidance for any coding agent (and human) working in this repo. It captures the
**durable** architecture, invariants, and conventions — the things that aren't
obvious from a single file and stay true as features come and go.

**This file deliberately does NOT describe the app's current feature set, data
shape, or API surface — those change constantly and any snapshot here would go
stale.** To learn what exists *right now*, read the source of truth directly:

- **What data is persisted / what fields exist** → `prisma/schema.prisma`
- **What HTTP endpoints exist** → the route handlers under `src/app/api/`
- **What business logic / use-cases exist** → the modules under `src/modules/`
- **What pages exist** → the routes under `src/app/`
- **What commands / dependency versions exist** → `package.json` + config files

**Before assuming a field, endpoint, table, or capability does or does not
exist, go look in the relevant source above.** Don't rely on this document, or
prior conversation, for the app's current state.

## What this is

A starter for **client-facing internal tooling**, built to be iterated on inside
a **MetaBuilder** build session. Standardized stack so every client app is the
same shape:

- **Next.js (App Router) + React + TypeScript**, a **single deployable**.
- **Postgres (Neon)** via **Prisma 7** (driver adapter).
- **Clerk** for identity + an invite-only, permission-based access module.
- **Tailwind v4 + shadcn/ui** for UI.
- Deployed on **Railway**; migrations run in the pre-deploy step.

(Exact versions and ports live in `package.json` / config — check there.)

## Architecture — domain-driven, layered

The whole point of the layering: **the domain has zero dependencies, and
everything depends inward.** Business logic is testable without a database or a
browser.

```
src/
  app-config.ts     The app's identity in ONE place (name, brand colour, start page…).
  env.ts            Typed, validated environment (fail-fast at boot).
  proxy.ts          Clerk "signed in?" gate + the list of public routes.
  lib/              Cross-cutting infrastructure:
    db.ts             Prisma client singleton (pooled Neon via driver adapter).
    control-plane.ts  OPTIONAL, fail-safe editable-config reader.
    utils.ts          UI class-name helper (cn).
  modules/<context>/  ← One folder per bounded context. DDD lives here.
                        Shipped: access, activity, pwa, push, storage, ai, shared.
    domain/           PURE logic, NO I/O — entities, value objects, policies.
    application/      Use-cases + ports (interfaces). Orchestrates I/O.
    infrastructure/   Port implementations (Prisma repositories, adapters).
  app/                Next.js routes — the THIN transport + UI layer.
    api/.../route.ts    Thin HTTP handlers: authenticate, parse, delegate.
    (dashboard)/        Authed UI; the (dashboard) layout enforces the auth gate.
  components/ui/      shadcn/ui primitives.

`src/modules/example/` is a complete reference slice (domain → application →
infrastructure → API → UI). It exists to be copied, then deleted.
```

**Which layer for which change** (respect this — it's the main design rule):

- **New computed/derived value or business rule** → put the pure function in
  `modules/<ctx>/domain/`. No Prisma, no HTTP, no env. Unit-test it beside the code.
- **New persisted field** → `prisma/schema.prisma` + a migration
  (`npm run db:migrate`), then thread it through the repository in `infrastructure/`.
- **New use-case** (a thing the app *does*) → `modules/<ctx>/application/`. It
  depends on a **port** (interface), never on Prisma directly, so it's testable
  with a fake repo.
- **New external integration** → define a port in `application/`, implement it in
  `infrastructure/`. Keep the raw external payload behind an anti-corruption map
  in the repository/adapter — nothing downstream touches a raw third-party shape.
- **New endpoint** → a thin handler in `src/app/api/`, delegating to a use-case.
  No business logic in the handler.
- **New UI** → a route under `src/app/`; Server Components read through the
  application layer directly, client writes go through a route handler.

## Auth — two layers

1. **Clerk** decides "signed in?" — enforced globally by **`src/proxy.ts`** (Next
   16's name for middleware; because the app uses a `src/` directory it MUST live
   there, or `clerkMiddleware()` never runs and every `auth()` throws). A route
   that must answer before sign-in (a webhook, `/api/version`) is added to its
   public list — an unlisted /api route answers **401** (never the sign-in page).
2. The **access module** decides "may this person use the app, and do what?" —
   below. **Never** trust the client for authz; always re-check on the server.

## Access control — `src/modules/access/` (invite-only, deny-by-default)

The template ships a real authorization layer as a bounded context. Clerk owns
*identity*; this module owns *authorization*, mirrored in the `app_user` table
(`prisma/schema.prisma`).

- **The invariant** lives in `domain/access-user.ts` → `decideAccess()`: no active
  `app_user` row ⇒ **denied**. An empty database admits nobody. Pure + fully
  unit-tested; don't rewrite it.
- **Permissions are CODE, roles are DATA** — the model to internalize:
  - A **permission** (`record:create`) is a capability the code checks. It exists
    only because code guards on it. All permissions are declared in
    `src/modules/access/permissions.ts` (the registry — app-owned).
  - A **role** is a client-defined row in the `role` table: a named bundle of
    permission keys. A client's super admin creates roles at runtime in `/admin`
    to match their org — with **no code change**. Two roles are seeded + reserved:
    `super_admin` (implicit ALL permissions, the floor, locked) and `member` (the
    default a newly-added person gets; deny-by-default, its permissions editable).
  - **To add a capability when you build a feature (the 3-step contract):**
    1. Add the permission to `permissions.ts` (key + label + group).
    2. Guard it: `await requirePermission('thing:do')` in the route/server action;
       `sessionCan(session, 'thing:do')` to show/hide UI (see `/example` + `/api/example`).
    3. It auto-appears as a checkbox in the `/admin` Roles editor.
  - **Seeing is a permission too — nothing is visible by default.** Give each
    area a `thing:view` key and guard its pages with it (Fynday renders
    `<NotInYourRole what="…" />`; the template's Example page shows the same
    idea inline), hide its menu entries and the panels of it shown on other
    pages. List the view key in the change keys' `implies` (permissions.ts) so
    "can change" always includes "can see" — resolution adds implied keys, and
    the role editor shows them ticked and locked ("Comes with …").
  - Never check `role === '...'` at a call site — check the **permission**. That is
    what lets a client invent roles without touching your code. Resolution is
    fail-safe: `super_admin` short-circuits to all permissions without a DB lookup;
    an unknown/deleted role key resolves to zero permissions (never throws).
  - Managing people & roles is **super-admin-only by design** — deliberately NOT a
    grantable permission, so it can't be handed to a custom role by accident.
- **The contract is CI-ENFORCED — you cannot merge past it** (`eslint-rules/access-guards.mjs`,
  wired in `eslint.config.mjs`; birth-state, not synced to existing clients):
  - `access-guards/no-hardcoded-role` — reds `session.role === '...'` anywhere.
    Use `session.isSuperAdmin`, `sessionCan(session, key)`, or `requirePermission(key)`.
    (Scoped to the session object on purpose, so `message.role === 'user'` in chat
    features is untouched.)
  - `access-guards/require-route-guard` — every exported handler (`GET`, `POST`, …)
    in `src/app/api/**/route.ts` must call a guard **in its own body**, or the file
    opts out with a `// @public-route: <reason>` comment (health probe, a webhook
    that verifies its own signature).
  - `access-guards/require-action-guard` — same for **server actions**: every
    function in a `'use server'` module (or with its own `'use server'`) must call
    a guard, or carry `// @public-action: <reason>`. Next exposes each one as a
    POST endpoint anyone can call with any arguments.
  - Both look in the function's own body, so a guard hidden in a helper reads as
    missing — keep the guard as the first line.
  - `src/modules/access/security-contract.test.ts` — the named invariant suite. If
    it goes red, you changed the security model; stop and confirm that's intended.
- **The floor**: `SUPER_ADMIN_EMAILS` (env) are always admitted as `super_admin`,
  even with no row or a deactivated one — break-glass, and how the first admin
  bootstraps. Cannot be demoted in-app.
- **Admission mode** is a **code constant**, `src/modules/access/config.ts`
  (`ADMISSION_MODE`), never an env var — changing security posture requires a PR.
  `'invite'` (default): only a super admin creates rows. `'domain'`: first sign-in
  from an `ALLOWED_EMAIL_DOMAINS` domain auto-creates a `member`.
- **Removal is deactivation, never deletion** — rows other tables reference (via
  `app_user.id`) must never be orphaned. There is deliberately no DELETE endpoint.
- **Where to call it**: `getAccessSession()` / `requireAccess()` /
  `requirePermission(key)` / `requireSuperAdmin()` from `src/modules/access/session.ts`
  (the bridge over Clerk). The `(dashboard)` layout already gates on it;
  `/api/admin/*` guard with `requireSuperAdmin()`, feature routes with
  `requirePermission()` — server-side (UI gating is cosmetic).
- **It is cheap to call — call it wherever you need the session.** It is
  memoized per request (React `cache()`), so the layout, the page and every
  server component share ONE resolution; and Clerk's profile API is only hit on
  a person's first sign-in (after that their email/name come from `app_user`).
  Don't thread the session through props to "save" a call, and don't call
  Clerk's `currentUser()` yourself for the email — use `session.email`.
- **Adding a person ≠ sending an email.** "Add person" in `/admin`
  pre-authorizes the email in `app_user` AND creates a password-less Clerk
  account for it (`infrastructure/clerk-identity-provider.ts`; Clerk marks it
  verified, sends nothing), so they can sign in with Google or an email code at
  once. The row stays **Pending** (`clerkUserId` null) until that first sign-in
  binds it by email — never pre-bind it: ids change if the app moves to another
  Clerk instance, emails don't. If Clerk fails, the add still succeeds with a
  `warning`. Nobody sets another user's password — Clerk does.
- **"View as" — a super admin sees and acts as someone else**
  (`domain/view-as.ts`, `application/view-as-actions.ts`, the band in
  `src/components/view-as-bar.tsx`). Started from Admin → People ("View as") or
  Roles ("See the app as this role"). A `view_as` cookie names the target; it is
  read only after the REAL signed-in person resolves to super admin and only for
  that same Clerk id, so it can never raise anyone's access. While it's on,
  `getAccessSession()` returns the TARGET's session (role, permissions, `user`)
  with `session.actor` = the real admin — every guard, page and query behaves as
  it would for them, with no per-screen code. Rules: code that must follow the
  real person reads `realPerson(session)` (push subscriptions do — the device is
  the admin's); domain records (uploadedById, verifiedBy…) take the effective
  person, so the test is real; the activity log keeps the truth via
  `actorIds(session)` → `actorId` = real admin, `asUserId` = who they were
  viewing as ("Arjun (as Seena)"). `session.userId` stays the real Clerk id —
  never key data on it. Start/stop guard: `requireRealSuperAdmin()`.

When an app needs record-level SCOPING (e.g. "only their region"), add it on top of
this — permissions answer *what action*, scoping answers *which records* — and
keep it in the **access module** (or the feature's use-cases), not in routes.

## Database & Prisma conventions

- **Connection URLs are not in `schema.prisma`.** Runtime uses the **pooled**
  `DATABASE_URL` through a driver adapter (`src/lib/db.ts`); migrations use the
  **unpooled** `DIRECT_URL` (`prisma.config.ts`). Use the right one for the job.
- **`DIRECT_URL` is optional and must stay that way.** A MetaBuilder preview
  database swaps only `DATABASE_URL` for the session's Neon branch, so build
  sandboxes run without `DIRECT_URL`; every reader falls back to `DATABASE_URL`.
  Never make it required in `src/env.ts`, and never set it in the MetaBuilder
  builder env — a static value there would migrate the *source* DB while the app
  reads the session branch.
- The Prisma client is **generated** (gitignored, regenerated by `postinstall`).
  Run `npm run db:generate` after editing the schema.
- The client is constructed **lazily** (`src/lib/db.ts`) — never at import — so
  builds/tests that don't query the DB don't need `DATABASE_URL`. Don't add
  import-time DB access.
- Migrations live under `prisma/migrations/`; created in dev with
  `npm run db:migrate`, applied non-interactively in deploy (Railway pre-deploy
  runs `prisma migrate deploy`). CI guards against schema↔migration drift.
- **Never `prisma db push`** — it changes the database without a migration, so
  production (which only runs migrations) breaks after the change is approved.
  If `db:migrate` can't create its shadow database (common on Neon), write the
  migration without one: save your pre-change `schema.prisma` somewhere, then
  `npx prisma migrate diff --from-schema <old.prisma> --to-schema prisma/schema.prisma --script`
  into `prisma/migrations/<yyyymmddhhmmss>_<name>/migration.sql`, and apply it
  with `npm run db:deploy`.
- **Migrations are additive by default.** Add columns nullable or with a default;
  never rename or drop in the same deploy that stops using something.

## Environment & config

- **All env access goes through `src/env.ts`** (typed + validated). Add new vars
  there; don't reach into `process.env` elsewhere. A missing/invalid required var
  fails fast at boot with a clear message. (Exception: `src/modules/pwa/build-id.ts`
  reads the platform's commit SHA, which nobody configures.)
- **An empty variable is an unset variable** (`emptyStringAsUndefined`).
  MetaBuilder and Railway blank variables rather than delete them. Outside
  `env.ts`, fall back with `||`, never `??` (`'' ?? x` is `''`).
- **Optional features are off until configured, and say so.** A new integration
  follows the storage/AI/push pattern: its vars are optional in `env.ts`, it
  exposes a `…Configured()` check, calls throw a `…NotConfiguredError` (→ 503),
  and the landing page's status panel gets a chip for it.
- The **Control Plane** integration (`src/lib/control-plane.ts`) is **optional and
  fail-safe**: unset creds or an outage → readers return `null` and the app falls
  back to in-code defaults. A Control Plane outage can never break the app.

## MetaBuilder integration

- This app is iterated on inside a **MetaBuilder build session**; the embedded
  chat widget (`src/components/metabuilder-chat.tsx`) is the collaboration channel.
  It loads only once `NEXT_PUBLIC_METABUILDER_BUILDER_ID` is set, and it pushes
  the signed-in person's email to the widget with `identify()`. Never configure a
  cookie "identity recipe" for it in MetaBuilder: Clerk's `__session` cookie is a
  JWT with no email, and such a recipe signs people out of the chat on every load.
- **People signed in here are signed in to the chat too** (no second MetaBuilder
  login): the component also hands the widget `getToken`
  (`src/lib/metabuilder-chat-token.ts`), a fresh one-use token from this app's
  Clerk JWT template `metabuilder`. Keep `skipCache: true` — MetaBuilder accepts
  each token once and Clerk otherwise returns a cached one for ~1 min. Go-live,
  once per app (until then the chat uses its own popup sign-in):
  1. Clerk → JWT templates → **New**, name `metabuilder`, lifetime 60, claims
     `{"aud":"metabuilder-widget","email":"{{user.primary_email_address}}","email_verified":"{{user.email_verified}}"}`.
  2. On the MetaBuilder builder, set `host_sso_issuer` to this app's Clerk
     Frontend API origin (`https://clerk.<domain>`, or `https://<name>.clerk.accounts.dev`
     on a development instance). `PUT /api/builders/<id>/inapp-chat` replaces the
     whole config — GET it first and send everything back, or the chat is switched off.
- **Ticket notifications are delivered by this app** (a browser allows one push
  pipe per origin): MetaBuilder POSTs a signed notification to
  `/api/integrations/metabuilder/notify`; see `src/modules/push/domain/metabuilder-notify.ts`
  for the contract and the one-sitting go-live steps.
- **One dev server**, port **3000**, `npm run dev`. Because the API is colocated
  (Next route handlers), the frontend calls `/api/...` relatively — **there is no
  separate API base URL to configure**. This keeps build-session setup minimal.

## MetaBuilder Intelligence — notes from the team agent (`src/modules/intel`)

The MetaBuilder team agent can leave short, evidence-backed **notes** in this app,
stuck to named **places** the app declares in its own code, and listed together on
`/intelligence`. MetaBuilder owns the notes and pushes every change to
`/api/integrations/metabuilder/notify` (event `intel.*`, handled before the person
lookup); this app mirrors them (`agent_note`) and decides who sees each one. Contract:
MetaBuilder `docs/design/intel-notes.md`.

- **Every new page and every record view gets its place** — one line:
  `<AgentNotes place="invoices" label="Invoices" permission="invoice:view" />`, and for a
  record `<AgentNotes place="invoice" id={invoice.id} label={invoice.number} kindLabel="Invoice" permission="invoice:view" />`.
  `place` is a stable slug, never reused or renamed; `id` is the record's id **exactly as
  this app's address opens it** (so a note's link lands on its record); `permission` is
  the key that sees the page (who may see shared notes there). Without a place, the
  agent can only put notes on `/intelligence`.
- **A form the agent may fill** (a note's button) declares itself in
  `src/modules/intel/application/actions.ts` (name, fields, the permission saving it
  needs) and is registered in `INTEL_FORMS` (`src/components/intel/intel-forms.tsx`).
  The form saves through the app's own route; nothing is written until the person saves,
  then it calls `accept`. The agent never writes app data.
- Notes are private to who asked unless shared; a shared note shows only to people
  holding its place's permission. `intelligence:view` is only for the `/intelligence` page.
- Needs `METABUILDER_NOTIFY_SECRET` + `NEXT_PUBLIC_METABUILDER_BUILDER_ID` (same as ticket
  notifications); without them the notes routes answer 503 and pages show nothing.

## UI & responsive layout

Every page must work from a **360px phone** up to a wide desktop. This is not
optional polish — clients open these tools on their phones. The template ships
the foundations; stay inside them and new UI is responsive by default.

- **Mobile-first, always.** Write the base (unprefixed) classes for the *small*
  screen, then add `sm:` / `md:` / `lg:` to *expand* for larger ones. Never the
  reverse. Tailwind breakpoints: `sm` 640px · `md` 768px · `lg` 1024px.
- **Page width & gutters → `<PageContainer>`** (`src/components/page-container.tsx`).
  Use it for every page shell (header band, main, footer); don't re-derive
  `mx-auto max-w-5xl px-…` inline. It owns the responsive gutter
  (`px-4` on phones → `px-6` from `sm`). Pass `className` to override width only.
- **Navigation → add links in `<MainNav>`** (`src/components/main-nav.tsx`), which
  is already responsive (inline on desktop, a collapsible hamburger menu on
  mobile). A new nav item inherits that for free — do **not** hand-roll a second
  nav or put links straight in the header. (Its mobile dropdown is positioned
  `absolute` against the nearest positioned ancestor, so keep the surrounding
  header `sticky`/`relative` — the shipped `(dashboard)` header already is.)
- **Layouts that place things side by side must stack on mobile.** Default to a
  single column and opt into columns with a breakpoint:
  `grid gap-4 sm:grid-cols-3`, `flex flex-col gap-2 sm:flex-row`. A bare
  `flex`/`grid-cols-N` with no breakpoint is the most common way to break mobile.
- **No fixed pixel widths on content** (`w-[640px]`). Use fluid widths
  (`w-full`, `max-w-*`, `flex-1`) so content reflows instead of forcing a
  horizontal scrollbar.
- **Touch targets ≥ ~36px** (`size-9`, `h-9`) for anything tappable; the shadcn
  `Button`/`Input` defaults already satisfy this.
- **Wide data (tables) → wrap in `overflow-x-auto`** so the table scrolls within
  its card instead of blowing out the whole page width on a phone.
- **Verify at two viewports, not one.** A green build does not prove responsive.
  When you change UI, view it at **~375px and at desktop** (see the browser-e2e
  step in the workflow) before calling it done.

## Shared features — how to use them

- **Errors → HTTP: `jsonError(err)`** (`src/modules/shared/api.ts`). Route
  handlers are `try { … } catch (e) { return jsonError(e) }`. Name your errors so
  it maps them: `…ValidationError` 400, `…NotFoundError` 404, `…ConflictError`
  409, `…NotConfiguredError` 503; access errors 401/403. Anything else is a
  logged, **generic** 500 — raw error messages never reach the browser.
- **Audit log** (`src/modules/activity`, `/admin/activity`): after an action
  worth answering "who did this?" succeeds, call
  `recordActivity(activityRepository, { ...actorIds(session), action: 'invoice.approved', subjectKind: 'invoice', subjectId, summary })`
  (`actorIds` from `src/modules/access/session.ts` — the real person, plus who
  they were viewing as).
  It never throws. For money/compliance changes write the row inside the same
  `prisma.$transaction` instead, so the change can't land without its record.
- **File uploads** (`src/modules/storage`): browser → bucket directly. Your
  guarded route calls `requestUpload(getStorage(), { folder, filename, contentType, declaredBytes })`
  (folder from ids YOU trust, e.g. `invoices/<id>`), the browser PUTs to the URL,
  then `confirmUpload` checks the real size before you save the key. Reads are
  `presignDownload(key)` behind a guarded route. Allowed types + size caps:
  `domain/content-type.ts`. Never proxy file bytes through a Next handler.
- **AI** (`src/modules/ai`): `askForText` / `askForObject({ llm, usage: aiUsageWriter }, { feature, actorId }, { system, user, schema, name, files })`.
  Every call is metered in `ai_usage` by feature. Keep prompts and zod schemas in
  the feature's own `domain/`. Structured output = OpenAI strict mode: every field
  required, use `.nullable()` not `.optional()`, and tell the model to return null
  rather than guess. PDFs and images can be passed as `files` (≤25 MB).
- **Push** (`src/modules/push`): `deliverToEmail(email, { title, body, url })`
  sends to every device an active person turned on. iPhones only receive it in
  the installed app. The switch lives on `/install` (account menu → App & notifications).
- **Installable app (PWA)** (`src/modules/pwa`, `src/components/pwa`, `public/sw.js`):
  - Rebrand via `src/app-config.ts` + `public/brand/mark.svg`, then
    `npm run gen:pwa-assets`, then bump `VERSION` in `public/sw.js` (icons are
    cached first — without a bump installed apps never see new ones).
  - The service worker caches only the shell — never pages or `/api`.
  - The update banner compares the page's build id with `/api/version` (public
    in `src/proxy.ts` — keep it there or the banner silently never shows).
  - iOS splash traps already handled in `src/app/layout.tsx` — don't undo them:
    the manual `apple-mobile-web-app-capable` tag, naming icons explicitly once
    `metadata.icons` exists, `prefers-color-scheme` on launch images, the root
    `<Suspense fallback={<Splash/>}>`, `fixed inset-0` (not `100svh`).
  - One bottom banner at a time (`BottomBanner`); lift `banner-slot` in
    globals.css if you add a bottom tab bar.
- **Times on screen → `<LocalTime>`** (`src/components/local-time.tsx`): the
  server runs in UTC, so format times in the browser, not during the server render.

## Commands

See `package.json` `scripts` for the authoritative list. Common ones:
`dev`, `build`, `start`, `typecheck`, `lint`, `test`, `test:db`, `gen:pwa-assets`,
and the `db:*` Prisma scripts (`generate` / `migrate` / `deploy` / `status` / `studio`).

## Conventions & guardrails

- **TypeScript strict**; keep `typecheck`, `lint`, and `test` green.
- **Keep `domain/` pure** — no Prisma, no HTTP, no env reads. Push logic down
  into it; it's the cheapest place to test. Unit tests live beside the code
  (`*.test.ts`); DB-backed tests are `*.integration.test.ts` and run only under
  `RUN_DB_TESTS=1`.
- **Add/update tests when behavior changes.**
- **Never commit secrets / `.env`.** Credentials come from the environment;
  declare them in `src/env.ts` and document them in `.env.example`.
- Prefer small, scoped changes that follow existing patterns over broad refactors.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
