# Decisions & deviations

Every place this build deviated from, or had to interpret, an ambiguous instruction in the
Phase 0/1 build spec, plus the "your call" decisions the spec explicitly deferred to us.
Ordered roughly by how load-bearing each one is.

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

**Recommendation for Phase 2 kickoff:** ship (a) immediately (it's a dashboard setting, not
code) and treat (b) as the real fix once encrypted content types (chat, voice notes, doodles)
actually exist — encrypting a table that currently holds no sensitive plaintext doesn't buy
anything yet. Do not advertise "permanently and irreversibly deleted" in product copy until
one of these is actually configured against the production project; today's `dissolve_pod()`
is necessary but not sufficient for that claim.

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
"Sign in" fallback link on that page now forwards `next` too. `JoinPage`'s post-accept redirect
was also changed from straight to `/dashboard` to `/onboarding`, since a user who joined
before ever visiting onboarding has no `profiles` row yet — `resolveOnboardingStep` already
handles "member of a full Pod but no profile" correctly (step 1, then straight to step 4 or
done), so this reuses existing logic rather than adding a special case.

## What wasn't run this session

Docker Desktop is installed on this machine, but `supabase start` needs it running Linux
containers, and the user's Docker install is set up for Windows containers, not Linux ones —
switching that is a real environment change they didn't want to make just for this. Local dev
against a hosted Supabase Cloud project instead of the CLI's local stack is documented as
option B in `/docs/setup.md` for exactly this situation. As a result, this session could not
itself execute:

- `supabase/tests/rls_default_deny.sql` (needs `supabase test db` against a running stack).
- `e2e/onboarding-join-dashboard.spec.ts` (needs a real Supabase project — local or hosted —
  reachable at `NEXT_PUBLIC_SUPABASE_URL`; the `.env.local` in this repo during development
  holds obviously-fake placeholder values solely so `npm run build` doesn't crash on missing
  env vars, not real credentials).

What *was* verified locally this session: `npm run build`, `npm run typecheck`, `npm run lint`,
and `npm run test` (19 unit/mocked-integration tests, including the new pod-isolation suite)
all pass clean. `docs/setup.md` has the exact commands to stand up the local stack and run both
suites for real; CI (`.github/workflows/ci.yml`) runs `supabase start` itself so the pgTAP and
Playwright suites execute on every PR even though they didn't execute in this session.

## OAuth (Google, Apple)

Wired generically through Supabase Auth's `signInWithOAuth` (`components/auth/oauth-buttons.tsx`)
rather than hand-rolled — per §6. Provider client IDs/secrets are configured in the Supabase
dashboard (Authentication → Providers), not as app env vars, since Supabase Auth is what talks
to Google/Apple directly; `.env.example` documents this so a fresh setup doesn't go looking for
`GOOGLE_CLIENT_SECRET` in this repo's env and come up empty. Neither provider has real
credentials configured against any project in this session — there's no Supabase project this
session has access to yet — so OAuth sign-in is implemented but unverified end-to-end. Flag
this before Phase 2 sign-off.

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

## Rate limiting fails open

`checkRateLimit()` (`lib/rate-limit.ts`) treats a Postgres error from the rate-limit RPC itself
as "allowed" (logs and continues) rather than blocking the request. An outage in the rate
limit table shouldn't take down sign-in/sign-up for everyone; the tradeoff is that the same
outage also disables rate limiting for its duration. Supabase Auth's own built-in protections
(§6) are the backstop during that window.
