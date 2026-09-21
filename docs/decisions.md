# Decisions & deviations

Every place this build deviated from, or had to interpret, an ambiguous instruction in the
Phase 0/1 build spec, plus the "your call" decisions the spec explicitly deferred to us.
Ordered roughly by how load-bearing each one is.

## Bugs only found by running against a real Supabase project

A later session wired this repo up to a real (personal dev) Supabase Cloud project and ran the
actual critical path -- sign-up, onboarding, invite, join, dashboard -- for the first time,
plus `npm run test:e2e` for real. Three genuine bugs surfaced that no amount of
typecheck/lint/unit-test/mock-based review had caught, because none of that exercises real
Postgres:

1. **RLS self-recursion on `pod_members`.** Its own "members can see their pod's roster" SELECT
   policy filtered by subquerying `pod_members` again, which re-triggers the same policy
   forever -- `infinite recursion detected in policy for relation "pod_members"` on literally
   the first authenticated query. Fixed in `0004_fix_pod_members_rls_recursion.sql` by routing
   the membership check through a `SECURITY DEFINER` helper function
   (`public.is_pod_member`), which bypasses RLS internally and breaks the cycle. This also
   transitively fixed every other policy that subqueries `pod_members` (`pods`, `pod_invites`,
   `pod_streaks`, `pod_keys`) -- they were tripping over the same recursive policy being
   applied to their subquery, not a separate bug each.
2. **Migration statement ordering in `0001_init.sql`.** The `profiles` and `pods` SELECT
   policies referenced `pod_members` before that table existed in the file -- a fresh
   `supabase db push` fails outright (`relation "public.pod_members" does not exist`) on
   statement 3. Fixed by moving those two policies to after `pod_members` is created (in-place
   edit to 0001, since this was caught before it ever succeeded against any real database --
   see the note on migration 0004 above for why that one is a forward-fix instead).
3. **`z.string().datetime()` rejected real Postgres timestamps.** PostgREST returns
   `timestamptz` values with a numeric UTC offset (`...+00:00`), not the `Z`-suffixed string
   Zod's `.datetime()` validator requires by default -- every response containing a
   `createdAt`/`joinedAt`/`expiresAt`/`dissolvedAt` field failed client-side schema validation
   after a perfectly successful API call. Fixed with a shared `isoTimestampSchema` helper
   (`lib/schemas/common.ts`, `datetime({ offset: true })`) used everywhere instead of the bare
   validator.
4. **Join-before-profile violated a foreign key.** `pod_members.user_id references
   profiles(id)`, but a brand-new partner who followed an invite link before ever visiting
   onboarding had no `profiles` row yet, so `accept_pod_invite()` failed with
   `insert or update on table "pod_members" violates foreign key constraint
   "pod_members_user_id_fkey"`. This was actually introduced earlier in this same build (the
   sign-up `next`-param fix that routes a new partner straight to the invite instead of
   onboarding first) -- fixed by having `/join/[token]` require the profile step
   (`StepProfile`, reused inline) before showing "Accept & join" at all, rather than trying to
   thread the invite token through the general onboarding flow.

None of these were reachable from the mocked route-handler tests in
`test/api-pod-isolation.test.ts` or from `npm run build`/`typecheck`/`lint` -- all of which
stayed green throughout, because none of them execute real Postgres or a real client-server
round trip. This is the concrete case for keeping `npm run test:e2e` and the pgTAP suite in CI
(`.github/workflows/ci.yml`) rather than treating static checks as sufficient sign-off.

## Backup retention vs. "zero server-side backups retained" (§7)

**Flagged, not silently resolved, per the spec's explicit instruction.** `dissolve_pod()`
(`supabase/migrations/0001_init.sql`) does a real `delete from public.pods where id = ...`,
which cascades through every Pod-scoped table and is the part of this guarantee within the
application's control: the moment the function returns, the live database has no trace of the
Pod. It does **not** touch Supabase's point-in-time-recovery snapshots or storage backups,
which will retain the deleted rows/files for whatever retention window the project is
configured with (Supabase Cloud defaults to 7 days on Pro+, none on the Free tier).

This is unresolved by design — it needs a product/legal decision, not an engineering one:

- **(a)** Shorten PITR retention to the minimum the plan allows and disclose the window
  explicitly in the privacy policy ("deleted data may persist in backups for up to N days").
- **(b)** Give each Pod its own encryption key (building on the E2EE foundation below) and
  destroy that key on dissolve, so backup-retained ciphertext becomes unrecoverable even
  though the bytes briefly persist. Stronger guarantee, more engineering (every Pod-scoped
  write needs to go through that key, not just the E2EE-marked fields), and still doesn't
  cover metadata that must stay queryable in plaintext (e.g. `pods.structure`).

**Decided (2026-09-21): (a), and specifically the free end of it.** `kindling-production` will
run on Supabase's **Free tier**, which has no point-in-time-recovery at all — not "7 days
shortened to N," but zero. That means the "zero server-side backups retained" claim holds
today without writing any privacy-policy disclosure or touching `dissolve-pod-dialog.tsx`,
because there's no backup window to disclose. This is a deliberate, cheap way to make the
claim true rather than a placeholder pending future work.

**This decision is conditional on staying on Free tier.** The moment `kindling-production`
moves to Pro (for the operational-resilience reasons Pro exists — a real PITR window is
useful insurance against an operational mistake, not just a privacy question), this section
must be revisited: write the actual privacy-policy disclosure and update the Dissolve Pod
dialog's copy *before* advertising the upgrade, not after. Don't let a plan-tier change
silently reopen a promise this doc already closed. Treat (b) as before — worth building once
encrypted content types (chat, voice notes, doodles) exist, not before.

## E2EE key management (§7)

Each Pod gets one `crypto_box` keypair (`lib/crypto.ts`, `libsodium-wrappers`), generated
client-side by whoever creates the Pod:

- The **public** half is uploaded to `pod_keys.public_key` via the `set_pod_public_key` RPC —
  the only half Postgres ever sees.
- The **private** half is never sent to any server. It's base64-encoded into the invite
  link's URL fragment (`/join/[token]#k=...`) — browsers never transmit a URL fragment to a
  server on navigation or redirect — and each accepting member reads it client-side from
  `location.hash` and stores it in their own `localStorage`.

Deliberate scope cut: there is no multi-device key sync. The private key exists only on
whichever device(s) were present for Pod creation or the join flow. A member who signs in on
a second device today has no way to decrypt E2EE content there. Solving that (e.g. wrapping
the Pod private key with a passphrase-derived key and syncing the wrapped blob through
Postgres) is real design work that belongs in whichever later phase actually ships encrypted
content — building it speculatively now, with the "later phase" pgTAP tests failing to prove
its ux, would have been building against a moving target and got the DoD deferred. The
storage/RLS boundary (`pod_keys` table, `pod-media/{pod_id}/...` prefixing) is in place today
specifically so that phase doesn't need a migration to bolt it on.

## No `partnerA`/`partnerB` anywhere (§4.2)

`PartnerPresence` (`components/dashboard/partner-presence.tsx`) takes `partners: PodMember[]`,
the dashboard API returns `members: PodMember[]` unconditionally sized 1–6, and `pod_members`
has no positional column. Couple is the only structure with working invite/join logic this
phase (`create_pod_invite`/`accept_pod_invite` both just check `count(*) < pod_max_members`),
but nothing in the component API, schema, or table shape assumes exactly two members — Trio
just needs its second invite slot wired up, not a data model change.

## Onboarding resumability (§4.2 step 3)

No separate "onboarding progress" table. Each step persists immediately to the real resource
it's creating (`profiles` upsert, `create_pod` RPC, `update_pod` RPC), and
`resolveOnboardingStep()` (`lib/onboarding.ts`) derives the current step by reading that state
back — no profile → step 1, profile but no Pod → step 2, Pod but <2 members → step 3, Pod full
but no anniversary → step 4, otherwise done. A user who drops off mid-flow and comes back
lands on the right step automatically, and there's no second source of truth that can drift
from the actual data.

## Profile upsert instead of a separate onboarding-create endpoint

`PATCH /api/settings/profile` handles both "create the profile during onboarding" and "edit
it later in Settings" with the same upsert. The spec lists these as conceptually different
things (§4.2 step 1 vs. §4.2 Settings), but they write the same row with the same validation,
and a separate `POST /api/onboarding/profile` would just be the same handler under a second
route to keep in sync. `displayName` is required only when no row exists yet (enforced in the
handler, not the schema, since it's conditional on existing state).

## Dissolve confirmation phrase, not "type the Pod name" (§7)

The data model has no user-facing Pod name field (`pods` has `structure`, not `name`). The
spec's "type the Pod's name" is a couple-app-generic pattern this schema doesn't support
directly, so `DissolvePodDialog` requires typing the fixed phrase `DISSOLVE OUR POD`
(`app/api/pods/[id]/dissolve/route.ts`) instead — same friction/irreversibility signal, no
extra column. Worth revisiting if Pods get a display name later (e.g. an auto-generated one
from members' display names).

## RLS is enforced twice, deliberately (§5.2)

Every Pod-scoped table ships an RLS policy in the same migration that creates it
(`supabase/migrations/0001_init.sql`), and `supabase/tests/rls_default_deny.sql` (pgTAP)
proves the fallback is actually deny-by-default, not just documented as such. On top of that,
every API route re-checks `pod_id`/membership explicitly before calling into a table or RPC
(e.g. `GET /api/dashboard` looks up the caller's own `pod_members` row rather than trusting a
`podId` from the client at all). Mutations go through `SECURITY DEFINER` Postgres functions
(`create_pod`, `accept_pod_invite`, `dissolve_pod`, etc.) that re-implement the same
membership check inside the function body, because a `SECURITY DEFINER` function bypasses RLS
internally — the check has to live somewhere, and putting it in the function keeps "one gate
per mutation" true even though RLS itself can't be that gate for writes routed this way.

`test/api-pod-isolation.test.ts` (added this session) proves the route-handler side of this at
the application layer: a signed-in user with no membership row gets 404 from
`GET /api/dashboard` and `PATCH /api/settings/pod`, and a non-member gets 403 from the
`dissolve`/`key` routes when the underlying `SECURITY DEFINER` function rejects them. **This
does not replace the pgTAP suite** — it mocks the Supabase client, so it proves the route code
handles a denial correctly, not that Postgres actually produces one. The pgTAP suite proves
the latter but needs a running Supabase stack (`supabase test db`), which this session's
sandbox doesn't have (Docker Desktop installed but its daemon isn't running here — see
"What wasn't run this session" below). Both suites should stay green in CI, which does have a
place to run `supabase start`.

## Hand-authored `lib/supabase/database.types.ts`

Normally generated with `supabase gen types typescript --project-id ...`, which needs a
reachable Supabase project. None was configured this session (no `.env.local` with real
credentials was ever committed, correctly — see `.gitignore`), so these types are maintained
by hand, kept in sync field-for-field with `supabase/migrations/*.sql`. **Regenerate this file
for real once a project exists** and delete this hand-maintained version; until then, a
migration that adds a column and forgets to update this file will not be caught by
`tsc --noEmit` — only by actually exercising the query at runtime. This is the one place in
the stack where the "validate the same schema on both ends" principle from §4.3 doesn't fully
hold, because there's no live schema to generate against yet.

## `middleware.ts` → `proxy.ts`

This Next.js version (16.3.5) deprecated the `middleware` file convention in favor of `proxy`
(same behavior, renamed export) — per `node_modules/next/dist/docs/.../proxy.md`, which
`AGENTS.md` requires checking before writing code against this non-standard Next.js build.
Migrated via the file rename + export rename (`export async function proxy(...)`); the
internal helper module `lib/supabase/middleware.ts` keeps its name since it's an ordinary
module, not the special file Next.js looks for.

## Sign-up dropped the invite `next` param (fixed this session)

`/sign-up?next=/join/[token]` (linked from the join page's "Create an account to join" button)
was parsed nowhere — `SignUpPage` always redirected to `/onboarding` on success, silently
discarding which invite the new user came from. A brand-new partner following an invite link
would have landed in onboarding step 2 and created their *own* Pod instead of joining the
inviter's. Fixed by reading `next` via `useSearchParams()` (wrapped in `<Suspense>`, same fix
`/sign-in` already had) and redirecting there instead of `/onboarding` when present; the
"Sign in" fallback link on that page now forwards `next` too.

This fix's first version routed the post-accept redirect from `/dashboard` to `/onboarding` on
the theory that `resolveOnboardingStep` would send a profile-less new joiner to step 1. That
theory was wrong in a way only real Postgres caught — see "Join-before-profile violated a
foreign key" above for the actual fix (the profile step now gates "Accept & join" on the join
page itself, before the invite is ever accepted).

## What was verified against a real Supabase project

A later session in this build connected the app to a real (personal dev) Supabase Cloud
project — see `/docs/setup.md` option B, chosen because the user didn't want to switch Docker
Desktop to Linux containers just to run `supabase start` locally. Against that real project:

- `npx supabase db push` applied all four migrations cleanly.
- `npm run test:e2e` (Playwright, real browser contexts, no mocks) passed the full critical
  path: sign-up → onboarding → invite created → second partner signs up through the invite →
  both dashboards render showing each other's presence card.
- Manual sign-up/onboarding through the actual browser confirmed the marketing page, auth
  forms, and onboarding wizard render correctly against real data.

`supabase/tests/rls_default_deny.sql` (pgTAP) was **not** run this way — it needs a local
Postgres instance (`supabase test db`), which isn't available against a hosted Cloud project.
It still runs in CI, which spins up the local stack fresh on a Linux runner regardless of what
any given contributor's machine supports locally.

`npm run build`, `npm run typecheck`, `npm run lint`, and `npm run test` (19 unit/mocked-
integration tests) all pass clean throughout. `docs/setup.md` has the exact commands to stand
up either a local stack or a hosted project and run both suites; CI
(`.github/workflows/ci.yml`) also runs `supabase start` and both suites on every PR.

## OAuth (Google, Apple)

Wired generically through Supabase Auth's `signInWithOAuth` (`components/auth/oauth-buttons.tsx`)
rather than hand-rolled — per §6. Provider client IDs/secrets are configured in the Supabase
dashboard (Authentication → Providers), not as app env vars, since Supabase Auth is what talks
to Google/Apple directly; `.env.example` documents this so a fresh setup doesn't go looking for
`GOOGLE_CLIENT_SECRET` in this repo's env and come up empty. Neither provider has real
credentials configured against the dev project connected this session — so OAuth sign-in is
implemented but still unverified end-to-end (email/password now is, see above). Flag
this before Phase 2 sign-off.

**Checked (2026-09-21), not yet exercised for real:** neither sign-up path creates a
`profiles` row via a database trigger — `supabase/migrations/` has no
`handle_new_user`/`on_auth_user_created` trigger. Email/password sign-up gets a `profiles`
row from the onboarding wizard's `StepProfile` PATCH call, which is reached because
`/api/auth/sign-up` sends the new user to `/onboarding`. OAuth's callback
(`app/auth/callback/route.ts`) instead redirects straight to `/dashboard`. That *should*
still work — `/api/dashboard` 404s with no Pod yet, and the dashboard page's `useEffect`
bounces a null result to `/onboarding` — but this fallback path has never actually run
against a real OAuth sign-in, only been reasoned about. Verify it for real, against both
Google and Apple, before trusting it; don't assume the self-heal holds just because the code
reads like it should.

## Avatar URLs are long-lived signed URLs, not re-signed on read

`uploadAvatar()` (`components/onboarding/step-profile.tsx`) creates a signed URL valid for one
year and stores that string directly in `profiles.avatar_url`, rather than storing the storage
path and re-signing on every read. Simpler for this phase (no extra route, no expiry-refresh
logic in the dashboard), but the signed URL is a bearer credential valid for a year — anyone
who captures it can view that avatar without auth until it expires. Fine for this phase's
threat model (avatars aren't the sensitive content type; voice notes/doodles will be, and
those must not repeat this pattern). Revisit before shipping a content type where this
matters: store the path, add a short-lived signed-URL route.

## Presence indicator is static

The green "online" dot in `PartnerPresence` is always on — real presence needs Supabase
Realtime (presence channels), which is out of scope for this phase per §2 (no chat/realtime
features). `localTime` is real (computed server-side from each member's stored IANA timezone,
`lib/time.ts`); only the online/away dot is a placeholder.

## Dashboard presence card showed yourself, not just your partner

Found by actually role-playing a couple: two isolated Playwright browser contexts signed up,
onboarded, and joined a Couple Pod as two different people, then both dashboards were
screenshotted. Both showed *both* names in "Your people" — Avery's own dashboard listed Avery
and Sam, not just Sam. `app/api/dashboard/route.ts` returns every `pod_members` row for the
Pod unfiltered (correct — Settings' "Pod members" roster at
`app/(app)/(shell)/settings/page.tsx:106` needs that same unfiltered list, including self),
but the Dashboard page passed it straight into `PartnerPresence` without excluding the viewer.
Fixed client-side in `app/(app)/(shell)/dashboard/page.tsx`: fetch the viewer's own profile
via `useProfile()` and filter `data.members` by `userId !== profile?.id` before rendering.
Chose the client-side filter over changing the API response specifically so Settings keeps
working unmodified. Re-verified against the same two live sessions (screenshot diff) plus the
full `e2e/onboarding-join-dashboard.spec.ts` two-context suite. This is the same category of
bug as the four in the section above — invisible to typecheck/lint/unit tests because none of
them render the Dashboard as two distinct logged-in users simultaneously.

## Rate limiting fails open

`checkRateLimit()` (`lib/rate-limit.ts`) treats a Postgres error from the rate-limit RPC itself
as "allowed" (logs and continues) rather than blocking the request. An outage in the rate
limit table shouldn't take down sign-in/sign-up for everyone; the tradeoff is that the same
outage also disables rate limiting for its duration. Supabase Auth's own built-in protections
(§6) are the backstop during that window.
