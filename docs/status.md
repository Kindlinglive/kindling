# Kindling — Status

Last updated: 2026-09-21. Snapshot of the Phase 0/1 foundation build: what's implemented, what's
been verified against a real Supabase project, what's still broken or unfinished, and what to
do about each. See `/docs/decisions.md` for the *why* behind every non-obvious call, and
`/docs/setup.md` for how to run any of this yourself.

Git state as of this writing: 3 commits on `master`, no remote configured, working tree clean.

---

## 1. What's implemented

### Frontend (Next.js 16 App Router, TypeScript, Tailwind, shadcn/ui)

| Area | Files | Notes |
| --- | --- | --- |
| Marketing landing page | `app/(marketing)/page.tsx`, `components/marketing/*` | SSR, hero + four Micro-Expedition pillars |
| Auth screens | `app/(auth)/{sign-up,sign-in,forgot-password,reset-password}/page.tsx` | Email/password + Google/Apple OAuth buttons |
| Onboarding wizard | `app/(app)/onboarding/page.tsx`, `components/onboarding/*` | 4 steps: profile, structure, handshake, anniversary. Resumable — no separate progress table, derives current step from server state (`lib/onboarding.ts`) |
| Dashboard | `app/(app)/(shell)/dashboard/page.tsx`, `components/dashboard/*` | Partner presence card (array-based, not `partnerA`/`partnerB`), streak card, mobile bottom-tab-bar / desktop sidebar |
| Settings | `app/(app)/(shell)/settings/page.tsx` | Profile edit, anniversary edit, Pod roster, theme toggle, Dissolve Pod (typed confirmation phrase) |
| Explore / Chat | `app/(app)/(shell)/{explore,chat}/page.tsx` | "Coming soon" stubs, nav present but disabled |
| Theme system | `lib/theme.tsx`, `app/globals.css` | Light/twilight dark mode, `prefers-color-scheme` + manual override, no hydration-mismatch flash |
| Error handling | `components/error-boundary.tsx`, `lib/api-client.ts` | Shared error boundary + typed API client, all API errors in `{ error: { code, message } }` envelope |

### Backend (Next.js Route Handlers + Supabase)

All routes in `app/api/`: auth (sign-up, sign-in, forgot-password), onboarding (pod, invite,
join/[token]), dashboard, settings (profile, pod), pods/[id] (dissolve, key), join/resolve
(passcode lookup), auth/callback (OAuth). Every route goes through `lib/api/route-helpers.ts`
(`requireUser`, consistent error responses) and validates against shared Zod schemas in
`lib/schemas/`.

### Database (Postgres via Supabase)

Four migrations in `supabase/migrations/`:

- **`0001_init.sql`** — `profiles`, `pods`, `pod_members`, `pod_invites`, `pod_streaks`,
  `pod_keys` tables; RLS enabled + policy on every one; `SECURITY DEFINER` functions for every
  mutation (`create_pod`, `create_pod_invite`, `get_invite_preview`, `accept_pod_invite`,
  `set_pod_public_key`, `update_pod`, `dissolve_pod`); private storage buckets (`avatars`,
  `pod-media`) with path-prefixed RLS.
- **`0002_auth_rate_limit.sql`** — Postgres-backed rate limiting for auth endpoints.
- **`0003_invite_passcode_lookup.sql`** — resolves an 8-character spoken passcode back to a
  full invite token.
- **`0004_fix_pod_members_rls_recursion.sql`** — fixes the RLS recursion bug described in §2
  below.

`supabase/tests/rls_default_deny.sql` (pgTAP) proves every Pod-scoped table has RLS enabled
with at least one policy, and that RLS-with-no-policy denies all access by default.

### E2EE foundation

`lib/crypto.ts` — each Pod gets a `crypto_box` keypair (libsodium) generated client-side. Public
half → `pod_keys.public_key`. Private half → base64'd into the invite link's URL fragment
(`#k=...`, never sent to any server) → stored in the joining member's own `localStorage`. No
multi-device sync yet (documented scope cut, see decisions.md).

### Tests & CI

- `test/*.test.ts` (Vitest, 19 tests): schema validation, onboarding step resolution,
  timezone/local-time computation, and **`test/api-pod-isolation.test.ts`** — mocked
  route-handler tests proving a non-member gets 403/404 from every Pod-scoped API route.
- `e2e/onboarding-join-dashboard.spec.ts` (Playwright): real two-browser-context test of the
  full sign-up → onboarding → invite → join → dashboard path. **Passing against a live
  Supabase project as of this session.**
- `.github/workflows/ci.yml`: lint/typecheck/unit tests in one job; a second job spins up a
  local Supabase stack on the Linux runner, runs the pgTAP suite, builds, and runs the
  Playwright suite — on every PR.

### Docs

`README.md`, `docs/setup.md` (two paths: local Docker stack, or hosted Supabase Cloud project),
`docs/decisions.md` (every judgment call + the backup-retention conflict, flagged not resolved,
per §7 of the spec), `.env.example`.

---

## 2. What's been verified against a real Supabase project

This session connected the app to a real (personal dev) Supabase Cloud project —
`aishaahmed3470-arch's Project`, ref `fgqetqbrhhndmjwecgkr` — chosen over the CLI's local
Docker stack because the user didn't want to switch Docker Desktop to Linux containers. Against
that real project:

- All four migrations applied cleanly via `supabase db push`.
- `npm run test:e2e` passes: real sign-up, real onboarding, real invite generation, a second
  real browser context joining through the invite, both dashboards rendering each other's
  presence card.
- Manual click-through in the actual browser confirmed the landing page, auth forms, and
  onboarding wizard render and function correctly.
- `npm run build`, `typecheck`, `lint`, `test` all pass clean.

**Not verified this way:** `supabase/tests/rls_default_deny.sql` (pgTAP) — it needs a local
Postgres instance (`supabase test db`), which isn't available against a hosted Cloud project.
It does run in CI (Linux runner spins up the local stack fresh every time), just not on this
machine.

---

## 3. Bugs found and fixed this session

All four were invisible to typecheck/lint/unit tests — none of that exercises real Postgres or
a real client-server round trip. Full detail and fix rationale in `/docs/decisions.md`; summary:

1. **RLS infinite recursion on `pod_members`.** Its own SELECT policy queried `pod_members`
   again inside its own `USING` clause → `infinite recursion detected in policy for relation
   "pod_members"` on the very first authenticated query. **Fixed** — `0004_fix_pod_members_rls_recursion.sql`
   routes the check through a `SECURITY DEFINER` helper function (`public.is_pod_member`) that
   bypasses RLS internally.
2. **Migration statement ordering in `0001_init.sql`.** The `profiles`/`pods` RLS policies
   referenced `pod_members` before that table existed later in the same file → a fresh
   `db push` failed on statement 3. **Fixed** — policies reordered to after `pod_members` exists.
3. **`z.string().datetime()` rejected real Postgres timestamps.** PostgREST returns
   `timestamptz` as `...+00:00`, not `Z`-suffixed → every response with a `createdAt`/
   `joinedAt`/`expiresAt`/`dissolvedAt` field failed client-side schema validation after a
   successful API call. **Fixed** — shared `isoTimestampSchema` (`lib/schemas/common.ts`,
   `datetime({ offset: true })`) used everywhere instead of the bare validator.
4. **Join-before-profile violated a foreign key.** `pod_members.user_id references
   profiles(id)`, but a brand-new partner following an invite link before ever visiting
   onboarding had no `profiles` row yet → `accept_pod_invite()` failed with
   `violates foreign key constraint "pod_members_user_id_fkey"`. **Fixed** — `/join/[token]`
   now requires the profile step (reuses `StepProfile` inline) before "Accept & join" is even
   shown, rather than accepting first and hoping onboarding sorted it out.

---

## 4. Known issues / not yet fixed

Nothing is currently broken in the verified path (sign-up → onboarding → invite → join →
dashboard → settings → dissolve, Couple structure). What's listed here is either genuinely
open, deliberately deferred, or unverified — not a regression.

| Issue | Status | What would fix it |
| --- | --- | --- |
| **Backup retention vs. "zero server-side backups" (§7)** | Flagged, not resolved — needs a product/legal decision, not engineering | Pick (a) shorten PITR retention + disclose in privacy policy, or (b) per-Pod encryption key destroyed on dissolve. See decisions.md for the tradeoff. |
| **No Vercel deployment** | Not started | `vercel link` + set `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` as Vercel env vars (Preview + Production separately) + `vercel deploy` |
| **No staging/production Supabase project** | Only a personal dev project exists | Create separate Supabase Cloud projects for staging and production; never reuse the dev project's credentials there (§8) |
| **`lib/supabase/database.types.ts` is hand-authored** | Works today, but can silently drift from the real schema — a migration that adds a column won't be caught by `tsc --noEmit`, only at runtime | Once a stable project ref exists, run `supabase gen types typescript --project-id <ref> > lib/supabase/database.types.ts` and delete the hand-maintained version |
| **OAuth (Google, Apple) unverified end-to-end** | Wired via Supabase Auth's `signInWithOAuth`, but no real provider credentials configured against any project yet | Configure Google/Apple OAuth apps, add client ID/secret in Supabase dashboard → Authentication → Providers, test sign-in end-to-end |
| **Trio/Custom Pods are UI-only** | Selectable in onboarding, but invite/join logic only fully verified for Couple (2-member) pods | Verify `pod_max_members`/invite-slot logic for 3+ members; UI already accepts an array of partners, no component changes needed |
| **No multi-device E2EE key sync** | Deliberate scope cut — Pod private key lives only on the device present at creation/joining | Design a passphrase-wrapped key sync mechanism before any encrypted content type (chat, voice notes, doodles) ships |
| **pgTAP suite not run on this machine** | Needs local Postgres (`supabase test db`); this machine's Docker is set to Windows containers, not Linux | Either switch Docker Desktop to Linux containers and run `supabase start`, or trust CI (which does run it on every PR) |
| **Rate limiting fails open** | Deliberate — an outage in the rate-limit table shouldn't lock out all sign-ins | No action needed unless the tradeoff changes; Supabase Auth's own protections are the backstop |
| **Avatar URLs are long-lived signed URLs (1 year)** | Fine for avatars (not sensitive), but this pattern must not be reused for E2EE content types | When voice notes/doodles ship, store the storage path and re-sign on read instead |
| **One leftover Supabase access token** | `kindling-local-cli` (expires 2026-09-28 automatically) still listed at supabase.com/dashboard/account/tokens | Delete manually if you want it gone sooner; harmless until then |

---

## 5. Explicitly out of scope this phase (per the build spec, not bugs)

Real streak increment logic (table exists, logic doesn't), the Explore content library, chat,
voice notes, doodles, push notifications, billing. All stubbed as disabled nav items or "coming
soon" states so the information architecture is in place without half-built features.

---

## 6. Suggested next steps, in order

1. Decide the backup-retention question (§7) — it's a product call, not something to keep
   deferring.
2. Stand up separate staging and production Supabase projects; wire their credentials into
   Vercel and CI as environment-specific secrets.
3. Deploy to Vercel, get a real preview URL.
4. Configure and verify Google/Apple OAuth end-to-end.
5. Regenerate `database.types.ts` from the real (staging or prod) schema once one exists
   durably, and delete the hand-authored version.
6. Start Phase 2: real dual-key streak logic, Trio completion, Explore library.
