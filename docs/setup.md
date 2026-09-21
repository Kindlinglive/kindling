# Local setup

## Prerequisites

- Node.js 20+ and npm
- Either:
  - [Docker](https://www.docker.com/) running **Linux containers** (Docker Desktop's default
    on macOS; on Windows this means the WSL2 backend), for the local Supabase stack — see
    option A below; or
  - A free [Supabase Cloud](https://supabase.com/dashboard) project — see option B. This is
    the path if you don't want Docker running Linux containers on your machine (e.g. Docker
    Desktop set to Windows containers). It's a real hosted Postgres project, just used as your
    personal dev database instead of a shared one — keep it separate from staging/production
    (§8).
- The [Supabase CLI](https://supabase.com/docs/guides/cli) — no global install needed, every
  command below is written as `npx supabase ...`

## 1. Install dependencies

```bash
npm install
```

## 2. Get a Supabase project running

### Option A: local stack (Docker, Linux containers)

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

Then apply migrations:

```bash
npx supabase db reset
```

This runs every file in `supabase/migrations/` in order against the local database (and re-runs
them from scratch — safe locally, never run this against staging/production).

### Option B: hosted Supabase Cloud project (no Docker)

1. Create a free project at [supabase.com/dashboard](https://supabase.com/dashboard) — treat
   this as your personal dev project, not shared with anyone else's local setup.
2. Disable email confirmations for it (Authentication → Providers → Email → "Confirm email"
   off), matching what local dev expects (see option A's note above) — otherwise sign-up won't
   return an active session immediately and both manual testing and `npm run test:e2e` will
   hang waiting for a confirmation click that never comes.
3. Link the CLI to it and push migrations:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>   # from the dashboard URL
   npx supabase db push
   ```
4. `supabase test db` (the pgTAP RLS suite) needs a local Postgres to run pgTAP against, so it
   isn't available under this option — CI still runs it (on a Linux runner, via the local
   stack). Everything else (`dev`, `test`, `test:e2e`, `build`) works the same either way.

Either way, use `npx supabase migration new <name>` to scaffold new migrations — never
hand-edit the database directly, per the "no hand-edited DB" rule in the build spec.

## 3. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` — from the
`supabase start` output (option A; or `npx supabase status` if you started it earlier and lost
the output), or from your hosted project's Project Settings → API page (option B). Leave
`SUPABASE_SERVICE_ROLE_KEY` and the OAuth lines unset for local dev — nothing in this repo's
request-handling code reads the service role key, and OAuth isn't needed to exercise
email/password sign-up locally.

To test Google/Apple OAuth locally, configure the provider's client ID/secret in your project's
Studio (option A: `npx supabase status`'s Studio URL; option B: the dashboard), under
Authentication → Providers — not as an env var here; see `/docs/decisions.md`.

## 4. Run the app

```bash
npm run dev
```

<http://localhost:3000>.

## 5. Run the checks

```bash
npm run typecheck
npm run lint
npm run test         # unit + mocked route-handler tests (vitest)
npx supabase test db # RLS/pgTAP suite -- option A (local stack) only, see above
npm run test:e2e     # Playwright smoke test -- needs step 3's env vars, either option
```

`npm run build` also needs `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` set to
*some* syntactically valid values (even placeholders) because a few client components
construct a Supabase client at module scope, which Next.js evaluates while prerendering static
pages — see `/docs/decisions.md`. For an actual working app you need the real values from
step 3; a build with placeholder values will succeed but nothing that touches Supabase will
function at runtime.

## Separate environments (§8)

Whichever option you used above is your personal local dev project. Staging and production
should each be their own separate Supabase Cloud project (Project Settings shows each
project's own URL/anon key) — never point a local checkout or a PR preview deploy at the
production project's credentials. Set `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`
per-environment in Vercel's project settings (Preview vs. Production), and keep CI's Supabase
project (a fresh local stack started inside the Linux runner on every run, see
`.github/workflows/ci.yml`) separate from all of them.
