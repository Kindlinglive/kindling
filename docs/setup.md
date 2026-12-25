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
npx supabase test db # RLS/pgTAP suite -- option A (local stack); hosted: see "Environments"
npm run test:e2e     # Playwright critical path -- needs step 3's env vars, either option
```

`npm run build` also needs `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` set to
*some* syntactically valid values (even placeholders) because a few client components
construct a Supabase client at module scope, which Next.js evaluates while prerendering static
pages — see `/docs/decisions.md`. For an actual working app you need the real values from
step 3; a build with placeholder values will succeed but nothing that touches Supabase will
function at runtime.

## Environments (§8)

| Environment | Supabase project (org "Kindling", eu-central-1, Free) | Vercel target | URL |
| --- | --- | --- | --- |
| Personal scratch | `aishaahmed3470-arch's Project`, ref `fgqetqbrhhndmjwecgkr` (paused) | none | localhost only |
| Staging | `kindling-staging`, ref `mwamgupwfwbuuswkvvxq` | **Preview** | <https://kindling-staging-app.vercel.app> (behind Vercel Deployment Protection) |
| Production | `kindling-production`, ref `qnjxuudteihckureqbte` | **Production** | <https://kindling-one-dun.vercel.app> |
| CI | throwaway local stack inside the GitHub Actions Linux runner | none | none |

**The original dev project (`fgqetqbrhhndmjwecgkr`) is personal scratch only.** Never point
CI, Vercel, a shared branch, or anyone else's checkout at it. It's currently paused, and the
Free plan allows only 2 active projects per account, both now used by staging and production.
So to develop locally against a hosted database, point `.env.local` at **staging** (or use
option A's local stack). Never point it at production.

Vercel project: `kindling` in team `kindling6` (Hobby), functions pinned to `fra1` in
`vercel.json` to sit next to the Frankfurt databases. The env vars are scoped so the two targets
can never share values:

- Preview → `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` of **kindling-staging**
- Production → the same two keys for **kindling-production**

Both use the new publishable key (`sb_publishable_…`), not the legacy anon JWT: it can be
revoked on its own in the Supabase dashboard (Settings → API Keys). No service-role/secret key
is stored in Vercel; no request path reads one.

### Deploying

The repo isn't connected to Vercel's Git integration yet, because the Vercel GitHub app has no
access to the `Kindlinglive` org. Until it does, deploy from a clean checkout with the CLI:

```bash
npx vercel deploy --target preview --scope kindling6                       # staging build
npx vercel alias set <printed-url> kindling-staging-app.vercel.app --scope kindling6
npx vercel deploy --prod --scope kindling6                                 # production
```

`.vercelignore` keeps every `.env*` file and local build output out of the upload. Once the
GitHub app is installed on the org (github.com/apps/vercel → Configure), run
`npx vercel git connect` so pushes to `main` deploy Production and branches/PRs deploy Preview.

### Migrations against staging / production

```bash
npx supabase link --project-ref mwamgupwfwbuuswkvvxq   # staging first, always
npx supabase db push --remote
npx supabase link --project-ref qnjxuudteihckureqbte   # then production
npx supabase db push --remote
```

`db push` asks for each project's database password (or reads `SUPABASE_DB_PASSWORD`). The
passwords are kept in the owner's Google Password Manager (entries "supabase.com/staging-db" and
"supabase.com/production-db"). Lost? Reset one under Database → Settings in the dashboard. **Relink to staging afterwards** so a stray
`db push` never hits production by default.

Regenerate types from staging after any migration:

```bash
npx supabase gen types typescript --project-id mwamgupwfwbuuswkvvxq > lib/supabase/database.types.ts
```

### Auth settings per project

Pushed with `supabase config push` from a minimal per-environment config file that declares
only these keys, so nothing else on the hosted project is overwritten:

| | Staging | Production |
| --- | --- | --- |
| Site URL | `https://kindling-staging-app.vercel.app` | `https://kindling-one-dun.vercel.app` |
| Redirect allow-list | staging alias, `https://kindling-*-kindling6.vercel.app/**`, `http://localhost:3000/**` | production URL only |
| Confirm email | **off** (so e2e and manual tests get a session immediately) | **on** (Supabase default) |

**Production sign-up needs custom SMTP before public launch.** With "Confirm email" on,
Supabase's built-in mailer only delivers to members of the Supabase org and is heavily
rate-limited. Configure an SMTP provider under Authentication → Emails → SMTP Settings on
`kindling-production`.

### Post-deploy smoke test against staging

Staging sits behind Vercel Deployment Protection. The Playwright suite gets through with a
"Protection Bypass for Automation" secret, kept in the gitignored `.env.staging.local`:

```bash
# .env.staging.local
PLAYWRIGHT_BASE_URL=https://kindling-staging-app.vercel.app
VERCEL_AUTOMATION_BYPASS_SECRET=<from Vercel → Project → Settings → Deployment Protection>
```

```bash
set -a; source .env.staging.local; set +a
E2E_DB_TARGET=mwamgupwfwbuuswkvvxq npm run test:e2e
```

The suite tests the **deployed** staging build, so deploy first (see Deploying) or you are
testing the previous version.

`E2E_DB_TARGET` is optional. It lets `e2e/streak.spec.ts` rewrite streak history through
`supabase db query` for the grace-day scenario. Use `local` for the local stack (CI does this),
or a staging ref. `e2e/helpers.ts` refuses the production ref. Without it that step is
recorded as skipped, and the rest of the test still runs.

Each run creates 7 accounts. The app's own sign-up limit (`lib/rate-limit.ts`) allows 10 per
IP per hour, so a second run within the hour returns 429. To reset staging only (never
production):

```bash
npx supabase db query --remote=mwamgupwfwbuuswkvvxq "delete from public.auth_rate_limits"
```

### RLS/pgTAP suite against a hosted project

`bash scripts/pgtap-remote.sh mwamgupwfwbuuswkvvxq` runs every file in `supabase/tests/`
this way and prints `ok`/`FAIL` per file (it refuses the production ref). The manual version:

`supabase test db` needs Docker in Linux-container mode, even with `--remote`. Without Docker,
run the same file in one rolled-back transaction (pgTAP is installed inside it and removed by
the rollback):

```bash
{ echo "begin;"; echo "create extension if not exists pgtap with schema extensions;";
  echo "set search_path = public, extensions;";
  sed -e '/^begin;$/d' -e 's/finish();/finish(true);/' supabase/tests/rls_default_deny.sql; } > /tmp/pgtap.sql
npx supabase db query --remote=mwamgupwfwbuuswkvvxq -f /tmp/pgtap.sql
```

`finish(true)` raises an error if any assertion fails, so the command succeeding means every
assertion passed. Staging only.

## Keeping the Free-plan Supabase projects awake

Supabase Free pauses a project after about a week without activity. The private Vercel
Schedule `supabase-keepalive` (`vercel.json`, handler `app/api/keepalive/route.ts`) runs daily
at 03:00 UTC in production and makes one small read against production and, through
`KEEPALIVE_STAGING_SUPABASE_URL` / `KEEPALIVE_STAGING_SUPABASE_ANON_KEY` (production env,
public anon key), staging. Run it by hand with `npx vercel schedules invoke supabase-keepalive
--scope kindling6`; see runs with `npx vercel schedules executions list supabase-keepalive
--scope kindling6`. If a project is paused anyway, restore it in the dashboard.
