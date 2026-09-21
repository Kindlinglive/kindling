# Local setup

## Prerequisites

- Node.js 20+ and npm
- [Docker](https://www.docker.com/) (Docker Desktop on macOS/Windows), running, for the local
  Supabase stack
- The [Supabase CLI](https://supabase.com/docs/guides/cli) — no global install needed, every
  command below is written as `npx supabase ...`

## 1. Install dependencies

```bash
npm install
```

## 2. Start the local Supabase stack

```bash
npx supabase start
```

First run pulls several Docker images and takes a few minutes. When it finishes it prints a
table of local URLs and keys — copy `API URL` and `anon key` into `.env.local` in the next
step. `npx supabase stop` shuts it down; state persists across restarts unless you pass
`--no-backup`.

This repo already has `supabase/config.toml` (created via `supabase init`) with email
confirmations disabled for local dev (`[auth.email] enable_confirmations = false`) — sign-up
returns an active session immediately instead of requiring a confirmation-link click, which is
what both `npm run test:e2e` and manual local testing expect. Don't flip this on for local dev
without also updating the Playwright spec and the sign-up flow's assumptions.

## 3. Apply migrations

```bash
npx supabase db reset
```

This runs every file in `supabase/migrations/` in order against the local database (and re-runs
them from scratch — safe locally, never run this against staging/production). Use
`npx supabase migration new <name>` to scaffold a new migration file; never hand-edit the
database directly, per the "no hand-edited DB" rule in the build spec.

## 4. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the `supabase start`
output (or `npx supabase status` if you started it earlier and lost the output). Leave
`SUPABASE_SERVICE_ROLE_KEY` and the OAuth lines unset for local dev — nothing in this repo's
request-handling code reads the service role key, and OAuth isn't needed to exercise
email/password sign-up locally.

To test Google/Apple OAuth locally, configure the provider's client ID/secret in
`npx supabase status`'s Studio URL (Authentication → Providers) — not as an env var here; see
`/docs/decisions.md`.

## 5. Run the app

```bash
npm run dev
```

<http://localhost:3000>.

## 6. Run the checks

```bash
npm run typecheck
npm run lint
npm run test         # unit + mocked route-handler tests (vitest)
npx supabase test db # RLS/pgTAP suite -- needs the local stack running (step 2)
npm run test:e2e     # Playwright smoke test -- needs the local stack + real env vars (step 4)
```

`npm run build` also needs `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` set to
*some* syntactically valid values (even placeholders) because a few client components
construct a Supabase client at module scope, which Next.js evaluates while prerendering static
pages — see `/docs/decisions.md`. For an actual working app you need the real local-stack
values from step 4; a build with placeholder values will succeed but nothing that touches
Supabase will function at runtime.

## Separate environments (§8)

Local dev uses the `supabase start` stack above (project ref never leaves your machine).
Staging and production should each be their own Supabase Cloud project (Project Settings shows
each project's own URL/anon key) — never point a local checkout or a PR preview deploy at the
production project's credentials. Set `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`
per-environment in Vercel's project settings (Preview vs. Production), and keep CI's Supabase
project (used to run `supabase start` fresh on every run, see `.github/workflows/ci.yml`)
separate from both.
