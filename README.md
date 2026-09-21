# Kindling

A private web platform for long-distance couples and trios to stay emotionally close through
daily shared rituals. This is the Phase 0/1 foundation build: authentication, encrypted
relationship Pods, and the Dashboard screen — the data model and security boundaries the rest
of the product gets built on.

**Deployed URL:** not yet deployed to Vercel. The app has been connected to a real (personal
dev) Supabase Cloud project and the full sign-up → onboarding → invite → join → dashboard path
has been verified end-to-end against it, both manually and via `npm run test:e2e` — see
`/docs/decisions.md`. Vercel deployment is still open, and that dev project is not a real
staging/production environment — see "Open questions for the next phase" below.

## What's built

- Public marketing landing page (SSR).
- Sign-up / sign-in (email+password, Google/Apple OAuth via Supabase Auth), forgot-password.
- Resumable onboarding wizard: profile creation, relationship-structure selection, the secure
  Pod handshake (invite link + spoken passcode), anniversary date.
- Authenticated Dashboard: partner presence card (name, computed local time, avatar), a
  streak counter card wired to a real `pod_streaks` row, mobile bottom-tab-bar /
  desktop-sidebar navigation. Explore and Chat are "coming soon" stubs.
- Settings: profile edit, anniversary edit, Pod roster, light/dark theme toggle, and
  irreversible "Dissolve Pod" behind a typed confirmation phrase.
- Postgres schema (Supabase) with Row-Level Security on every Pod-scoped table, verified by a
  pgTAP suite proving the deny-by-default fallback actually holds
  (`supabase/tests/rls_default_deny.sql`).
- E2EE key-management foundation for later phases: each Pod's `crypto_box` keypair is
  generated client-side; only the public half ever reaches Postgres.
- Zod schemas shared between API routes and the frontend fetch layer, a typed API client, and
  a consistent `{ error: { code, message } }` envelope on every route.

See [`/docs/status.md`](./docs/status.md) for a full snapshot of what's implemented, what's
verified working, and known issues with fixes.

See `/docs/decisions.md` for the reasoning behind every non-obvious call made while building
this, including the backup-retention conflict flagged (not silently resolved) in §7 of the
build spec.

## What was deliberately deferred

Per the build spec's scope: the Explore content library, chat/voice notes/doodles, push
notifications, and billing. These are stubbed as disabled nav items or "coming soon" states so
the information architecture is in place without half-built features. Trio/Custom Pods have UI
but only Couple is fully functional end-to-end this phase (see `/docs/decisions.md`).

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in from `npx supabase start`
npx supabase start
npx supabase db reset
npm run dev
```

Full instructions, including how to run the RLS and Playwright suites, are in
[`/docs/setup.md`](./docs/setup.md).

## Checks

```bash
npm run lint
npm run typecheck
npm run test          # unit + mocked route-handler tests
npx supabase test db  # RLS/pgTAP suite (needs the local Supabase stack)
npm run test:e2e      # Playwright smoke test (needs the local Supabase stack)
npm run build
```

All of these run in CI on every PR — see `.github/workflows/ci.yml`.

## Open questions for the next phase

- **Backup retention vs. "zero server-side backups" (§7):** flagged in `/docs/decisions.md`,
  needs a product/legal call between shortening PITR retention (fast, disclose in privacy
  policy) and per-Pod key destruction on dissolve (stronger, real engineering, only worth it
  once encrypted content types exist).
- **No Vercel deployment, and no staging/production Supabase project, exist yet.** Only a
  personal dev Supabase project has been connected so far (see above). `.env.local` (gitignored)
  holds either that project's real credentials or placeholder values, depending on the machine
  — see `/docs/decisions.md`. Standing up real staging/production projects and wiring CI/Vercel
  secrets is the first thing the next phase needs before anything here is live for users.
- **OAuth is wired but unverified end-to-end** — no Google/Apple credentials have been
  configured against any Supabase project yet.
- **Multi-device E2EE key sync doesn't exist.** The Pod private key lives only on whichever
  device was present for Pod creation/joining. Fine today (no encrypted content ships this
  phase); needs solving before chat/voice notes/doodles.
- **Real streaks, the Explore library, chat, trio-mode completion, and monetization** are all
  future-phase work this build's data model anticipates but doesn't implement — see §2/§5 of
  the build spec and `pod_streaks`'s placeholder shape.
