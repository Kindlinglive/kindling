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

## Phase 2 design: E2EE content and key recovery (decided 2026-12-09, before implementation)

Written before any encrypted content type shipped, as the Phase 2 brief requires.

**Content encryption.** All members of a Pod already share one `crypto_box` private key
(Phase 0). Content is **not** encrypted *to the public key* with sealed boxes: `pod_keys.public_key`
is readable server-side, so the server could forge "encrypted" messages that every member would
accept. Instead:

- A symmetric **content key** is derived from the private key: `K = BLAKE2b-256(key = podPrivateKey,
  message = "kindling/pod-content/v1")` (`crypto_generichash`). Only holders of the private key
  can derive it, so the server can neither read nor forge content.
- Every item is sealed with **XChaCha20-Poly1305** (`crypto_aead_xchacha20poly1305_ietf`) under a
  random 24-byte nonce. The **associated data** is `kindling/v1/{podId}/{purpose}/{itemId}`, with a
  client-generated UUID as the item id, which is also the row's primary key. The server can't move
  a ciphertext to another Pod, another message, or another field without decryption failing.
- Stored form: `v1.` + base64url(nonce ‖ ciphertext). Voice audio uses the same AEAD over the raw
  bytes and is uploaded to Storage as opaque `application/octet-stream`.
- **Encrypted:** chat text, voice audio and its metadata (duration, waveform peaks), doodle
  strokes, and every Micro-Expedition answer, guess and story turn. **Plaintext (metadata):**
  who sent something and when, its kind, the byte size of voice blobs, which expedition a Pod is
  on, and session state. Expedition answers are encrypted too, beyond the brief's minimum: they are
  as personal as chat, and the generic helper makes it cheap. Consequence: quiz agreement scores are
  computed client-side after decryption; the server only knows who has answered.
- Authorship is asserted by the server (`sender_id = auth.uid()`), not cryptographically signed.
  Any member holds the shared key, so a member could craft ciphertext, but can't post as someone
  else because the row's sender comes from their session. Per-member signing keys are a later
  upgrade if that threat model ever matters.

**Multi-device: recovery code, not a server-synced passphrase blob.** UX:

1. Settings → "Your Pod key" → **Show recovery code** (behind a warning) shows the private key as
   a 4-character-grouped Crockford base32 code with a 1-byte BLAKE2b checksum: 33 bytes, 53
   characters. A copy button is provided. Nothing is sent anywhere.
2. On a new device, anywhere the key is missing (Chat, Explore, Settings), a **"Restore your Pod
   key"** card accepts the code. It is decoded, its checksum verified, then the public key is
   re-derived (`crypto_scalarmult_base`) and **compared with `pod_keys.public_key`** before
   saving to `localStorage`. A typo or another Pod's code is rejected, never silently stored.
3. Inviting a third member (Trio) reuses this device's key. A device without it must restore
   first; it can never mint a fresh keypair over the existing one.

Why not the brief's "passphrase-wrapped" export: the code *is* a 256-bit secret, so wrapping it in
a user passphrase only helps when the wrapped blob lives somewhere less trusted than the user,
i.e. on our server. Storing it there puts an offline brute-forceable copy of every Pod key in
Postgres, protected only by human-chosen passphrases and Argon2id. That also needs the
`libsodium-wrappers-sumo` build, roughly 2× the bundle. The recovery code gives the same
"restore on a new device" capability with **zero** server-side key material. A synced
passphrase-wrapped blob stays the upgrade path if code-copying proves too much friction. This is
a deliberate deviation from the brief, recorded here.

**Media access: authenticated download, not signed URLs at all.** Voice blobs are fetched with
`storage.from('pod-media').download(path)` under the member's own session, gated by the Storage
RLS policy (members of that Pod only). That's stricter than the brief's "short-lived, re-signed
on read": no bearer URL is ever minted, so there's nothing to leak or expire, and the bytes are
ciphertext anyway. The avatar's 1-year signed URL pattern is not used anywhere in this phase.

## Phase 2 design: streak, Explore, Chat, Trio (decided 2026-12-09)

- **Trio streak rule: every current member must complete** (decided by the product owner,
  2026-12-09). Same rule for Couple and Custom, so there's no special case.
- **Trio quiz: everyone but the answerer guesses** (product owner, 2026-12-09). The answerer
  rotates daily through members in join order. All guesses and the real answer unlock together.
- **A "day" is each member's own local calendar date** (`profiles.timezone`). A Pod day D is
  complete once every member has a completion with `local_date = D`. Cross-midnight example:
  A (London) at 23:00 Mon and B (New York) at 01:00 UTC Tue, 20:00 Mon local, both complete
  "Monday". Each member's session for "today" is the Pod's session for *their* local date, so
  members in very different zones can briefly be on different days' sessions. That's correct:
  their days genuinely differ.
- **Streak logic lives in Postgres** (`SECURITY DEFINER` functions, migration 0005), not in a
  route handler: two members completing within milliseconds must not both read-then-increment.
  The function takes `select … for update` on the Pod's `pod_streaks` row. Time is a parameter
  on the internal functions (`_at` variants), so pgTAP tests the cross-midnight case with fixed
  timestamps (`supabase/tests/streak.sql`).
- **Completion primitive**: `pod_streak_completions(pod, user, local_date, source, source_id)`.
  `source` is a CHECK list (`'expedition'` only this phase), so a future trigger (for example a
  meaningful chat exchange) is a one-line constraint change, not a new table.
- **Increment rules** (applied when day D becomes complete): D already counted → no-op;
  previous counted day D-1 → +1; D-2 with a Flame Shield available → +1 and the shield absorbs D-1
  (`grace_used_on` records it, and the dashboard shows it); any other gap → restart at 1 and drop
  any unused shield. **Shield grant:** reaching 7+ consecutive days grants one shield if none is
  held and none was granted yet that calendar month. Max 1 held.
- **Reading the streak** never trusts the stored counter alone: `pod_streak_status()` reports 0
  if the last counted day is too old to continue. "Too old" is relative to the *earliest*
  member's local today: a day isn't over until it's over for everyone.
- **Explore**: one generic session mechanic. Every expedition type needs exactly **one
  contribution per member per session**, kinds `response` / `answer` / `guess` / `turn` /
  `confirm`. A member's contribution is their streak key for that day. Debates and stories are
  **turn-based, one turn each, in rotating order**, visible live (you build on the previous
  turn). Prompts and quizzes stay hidden until everyone has answered (RLS, not just UI). One
  turn each rather than several rounds keeps a daily ritual doable in one sitting and keeps "your
  key" simple. Multi-round stories are a later option.
- **Daily assignment**: pillar = day-number mod 4 (rotating through all four), then a random
  expedition from that pillar not used by this Pod in the last N days (`app_settings` row
  `expedition_repeat_window_days`, default 21, not hardcoded). Falls back to the
  least-recently-used one. Before anyone has contributed, a member may swap today's expedition
  for one picked from the library or the Randomize Dice.
- **Chat delivery**: Supabase Realtime `postgres_changes` (RLS-checked) with a 15s polling
  fallback. Realtime is the spec's intent, and the fallback covers networks that block websockets.
- **Doodles are stored as vector strokes** (normalized 0–1 points per stroke, color, width), not
  as rendered PNGs. They're 10–50× smaller, resolution-independent (crisp on any screen), and
  replayable, and they fit inside the message row's ciphertext, so no Storage object is needed.
  Tradeoff: a client has to render them, which is a few lines of SVG.
- **Doodle "home-screen" delivery: in-app only.** The spec's OS home-screen widget is a
  native-app capability no web app can provide. Delivery here: a prominent "New doodle from …"
  card on the Dashboard until it's seen, plus a full-width doodle card in the Chat feed. Revisit
  with a native shell or push notifications (Phase 3).
- **Limits** (enforced in Postgres; the bucket limit is enforced by Storage): text ≤ 4,000
  characters; doodle ≤ 150 KB ciphertext; voice ≤ 60 s and ≤ 1.5 MB per note (bucket hard cap
  2 MB per object), ≤ 30 voice notes per member per hour, ≤ 200 MB of media per Pod; ≤ 60
  messages per member per minute overall. Uploads to `pod-media` are checked by the Storage
  insert policy itself, so a client calling Storage directly can't bypass them.
- **Dissolve now deletes `pod-media/{pod_id}/`** through the Storage API before deleting rows,
  closing the gap recorded in the backup-retention section.

## Phase 2.1: one-tap key sharing and playable Expeditions (2026-12-09)

Prompted by the first real test on production. MD joined a Phase 1 Pod through the
invite-link sign-up bug, so MD's device had no key and Explore showed only the unlock card
("the game is dormant"). The quiz and skill screens also felt like "just highlighting".

**Key sharing between devices (migration 0010).** The owner asked whether the key could be
emailed. Sending it from our server would mean the server holds every Pod key, which ends
E2EE. Instead, a device without the key taps "Ask … to unlock this device". That posts only a
throwaway X25519 public key. Any member's device that has the key shows a "Share key" banner
and seals the Pod key to that public key (`crypto_box_seal`). The asking device opens it,
checks it against the Pod public key, and stores it. The server relays an opaque blob. Both
screens show the same 6-digit code, derived from the device key, so a substituted key would be
visible. Requests expire after 24 h, and each member can make 10 per hour.

**Email it to yourself** is still offered, as a `mailto:` link from Settings. It opens the
member's own mail app, so the code never passes through Kindling.

**Starting over when nobody has the key.** `reset_pod_key` replaces the public key, but only
while the Pod has no encrypted content (`pod_has_encrypted_content`), so nothing becomes
unreadable. After that, the request flow is the only way in. This deliberately reopens the
write-once rule from 0008 for that narrow, lossless case.

**Expeditions as games.** Each session now runs start → play → waiting → reveal:
- start explains how it works and how long it takes;
- quizzes use big lettered cards and a clear lock-in;
- skill challenges go one step at a time, with optional timers (`seconds`) and an animated
  box-breathing guide (`guide: "box-breath"`, seeded in 0010);
- waiting names who you're waiting for, links to Chat to nudge them, and polls every 5 s;
- reveal shows everyone's answers or the quiz score, plus "streak keys are in".

e2e: `e2e/key-sharing.spec.ts` reproduces the production situation end to end.

## Phase 2 implementation notes (2026-12-09)

What changed or was added while building the design above, in order of how much it matters.

**The Pod public key is now write-once (migration 0008).** `set_pod_public_key` used to
upsert, and onboarding generated a fresh keypair every time the handshake step mounted. Once
content is encrypted, either one orphans every message, and the upsert also let any single
member silently move the Pod onto a key the others never got. Now: the same key again is a
no-op, a different one raises `key_already_set`. Onboarding and the new Settings invite share
`lib/hooks/use-invite-link.ts`, which reuses this device's key and refuses to invite if the
device's key doesn't match the Pod's (it shows the restore card instead). pgTAP:
`supabase/tests/pod_keys.sql`.

**Bug: invitees who signed up through an invite link never received the Pod key.** The key
rides in the URL fragment (`#k=`), and the join page read `location.hash` only when the user
pressed Accept. A new invitee goes `/join/{token}#k=…` → `/sign-up?next=/join/{token}` →
back to `/join/{token}`, **without the fragment**. So they joined with no key. Fixed: the join
page copies the key into this tab's `sessionStorage` on first load and removes the fragment
from the address bar. Found by the Trio e2e test. Every e2e join now asserts the device holds
a key.

**Trio onboarding: move on after the second member.** `resolveOnboardingStep` already let a
Trio through once two members were in. The third member is invited from Settings → "Invite
another member", shown while seats are open. That link carries the *same* Pod key (asserted in
e2e). Expeditions need ≥2 members; the streak needs every current member.

**Session progress without leaking content (migration 0009).** RLS hides other members'
contributions until the reveal, which also hid *who* had already gone. The new
`expedition_session_meta(session)` returns only the contributor ids and the turn order. It is
members-only and comes from the same `_rotated_members()` the submit RPC enforces, so the
client never recomputes turn order. pgTAP: `supabase/tests/explore.sql`.

**Voice blobs are binary in Storage, not base64.** `encryptBlob`/`decryptBlob` store
`nonce || ciphertext` raw, and the text fields keep the `v1.` + base64url envelope. Same AD
binding, with `purpose = chat:voice-blob` and the message id.

**Dissolve deletes media, then keys.** The route checks membership (`is_pod_member`) first. It
then empties `pod-media/{pod}/` *before* the dissolve RPC, because afterwards the Storage
delete policy no longer recognises the caller as a member. After success the dissolving device
forgets the Pod key. Every other member's device forgets all Pod keys the next time it finds
it has no Pod (only on a settled answer, so a stale cache right after joining can't wipe a
fresh key). The server never held a private key, so any surviving ciphertext copies (host
logs, DR snapshots) are unreadable once members' devices forget it. That is the "per-Pod key
destruction" option from the backup-retention entry, reached without extra machinery.
e2e: the Trio test dissolves and checks that Storage is empty for that Pod.

**Grace-day e2e needs direct SQL.** "Yesterday was missed" can't be produced through the app.
`e2e/helpers.ts → runSql` runs setup SQL through `supabase db query`, but only when
`E2E_DB_TARGET` is set (`local` in CI, a staging ref by hand). It refuses the production ref.
Without it, the grace step records an annotation instead of failing.

**API error codes.** The SQL exception name is now the API error code (`not_your_turn`,
`session_not_today`, `rate_limited`, …), with 409 for state conflicts, 400 for bad input and
429 for limits. Storage RLS rejections on upload (quota, or 30 voice notes/hour) map to a
friendly "limit reached" message client-side.

**Sign-up budget in e2e.** The app allows 10 sign-ups per IP per hour. The suite now uses 7
(smoke 2, streak 2, Trio 3), which is why the streak cases share one Pod. Re-running within the
hour needs `delete from public.auth_rate_limits` on staging (never production).

## Bugs only found by running against hosted staging (2026-12-08)

The hardening pass ran the Playwright suite against the real Vercel staging deployment. That
meant real network latency, serverless cold starts, and JavaScript arriving over the internet.
It found six more bugs that local runs (fast localhost, warm server) had passed over. Four of
them would have hit real users:

1. **Anonymous invitees were bounced off their invite.** `/join/[token]` fetched the viewer's
   profile unconditionally. For a signed-out invitee that returns 401, and the global React
   Query error handler (`components/providers.tsx`) then called `router.push("/sign-in")`,
   about a second after the page loaded, dropping the invite. Locally the test clicked "Create
   an account to join" before the retry finished. Fixed: `useProfile({ enabled })`, enabled on
   the join page only once the client knows the visitor is signed in. The global handler now
   also keeps the current path as `?next=`.
2. **`router.push(next)` + `router.refresh()` raced after sign-up and sign-in.** The refresh
   re-requests the auth page, which the middleware redirects to `/dashboard` for signed-in
   users. On staging the refresh often won, so a new partner landed on `/dashboard` and lost
   the invite. Fixed both ways: the refresh is gone (pushing to a dynamic route already fetches
   fresh server data), and the middleware's signed-in-on-auth-page redirect now honors a
   sanitized `?next=`.
3. **A submit before hydration silently dropped `?next=`.** A click before React hydrates falls
   through to a native GET form submit, which reloads `/sign-up` and replaces the query string.
   The inputs have no `name`, so no credentials ever leaked into the URL, but the invite was
   lost. Fixed: auth-form submit buttons stay disabled until `useHydrated()` (`lib/use-hydrated.ts`)
   is true.
4. **Emailed auth links landed nowhere useful.** `signUp()` set no `emailRedirectTo`, so with
   confirmations on the link went to the Site URL with a `?code=` nothing exchanged. The
   password-reset link went straight to `/reset-password`, which also never exchanged its code.
   Now every emailed or OAuth link goes through `/auth/callback?next=…`, which exchanges the
   code, handles failure (redirecting to `/sign-in?error=…`, which shows a message), and
   forwards to `next`.
5. **Open redirect via `?next=`.** `/sign-in?next=https://evil.example` was passed straight to
   `router.push`. All `next` handling (pages, middleware, callback, sign-up's
   `emailRedirectTo`, OAuth buttons) now goes through `safeNextPath()` (`lib/safe-next.ts`,
   unit-tested in `test/safe-next.test.ts`). It accepts only same-origin relative paths,
   rejecting `//host`, `/\host`, and encoded variants.
6. **The test itself had been hiding #1–#3.** Every `toHaveURL(/\/join\//)`-style regex also
   matched query strings, so the "B is back on the invite" check passed while B was still on
   `/sign-up?next=/join/…`. The assertions now compare `url.pathname`.

Plus one in the pgTAP suite. See "pgTAP suite had never passed" below.

## pgTAP suite had never passed (found 2026-12-08)

`supabase/tests/rls_default_deny.sql` test 2 compared `count(...)` (`bigint`) with a bare `6`
(`integer`). pgTAP's `is(anyelement, anyelement)` needs both sides to be the same type, so the
file errored with `function is(bigint, integer, unknown) does not exist` before reporting any
result. CI runs this exact file, so **CI's `supabase-and-e2e` job cannot have been green**.
Every earlier doc line saying the suite "runs in CI" was an unchecked assumption. Fixed with
`6::bigint` (test 3 already cast its `0::bigint`). Verified against real staging Postgres in a
rolled-back transaction: 3/3 pass, a deliberately wrong copy fails with "1 test failed of 3",
and the rollback leaves no pgTAP extension or scratch table behind. An actual green CI run is
still to be confirmed: no authenticated `gh` access this session (see status.md).

## Hosting and environment choices (2026-12-08)

- **Staging is Vercel's Preview target, deployed from the CLI and aliased to
  `kindling-staging-app.vercel.app`.** The prompt allowed "default branch or a `staging`
  branch." Neither works yet: the Vercel GitHub app has no access to the `Kindlinglive` org,
  so there's no Git integration. Once it's installed, connect Git so `main` → Production and
  PR/branch → Preview, and keep the alias pointed at the latest staging-approved preview.
- **Staging stays behind Vercel Deployment Protection** (the Hobby default for previews).
  Automated smoke runs get through with a "Protection Bypass for Automation" secret, so staging
  test data is never publicly reachable.
- **Publishable keys (`sb_publishable_…`), not the legacy anon JWT.** Same client role and the
  same RLS, but each key can be revoked on its own without rotating the project's JWT secret.
- **Functions pinned to `fra1`** (`vercel.json`). Both databases are in eu-central-1 and the
  Vercel default is `iad1`, which put a transatlantic round trip on every Supabase call (and
  `proxy.ts` makes one on every request).
- **Email confirmation: off on staging, on (default) on production.** Staging needs immediate
  sessions for e2e. Production keeps verified emails. **Launch blocker:** Supabase's built-in
  mailer only delivers to members of the Supabase org and is heavily rate-limited, so
  production sign-up needs a custom SMTP provider. That's the user's call: which provider and
  which sending domain. A production sign-up probe showed Supabase does attempt to send there.
- **The dev project stays paused and is never used for shared work.** The Free plan allows 2
  active projects per account; staging and production use both. Local dev against a hosted
  database should point `.env.local` at staging.
- **No dev-key rotation was needed.** A full `git log -p --all` scan found no JWTs and no
  `sb_` keys ever committed, and `.env.example` is the only env file ever tracked. The dev
  project's publishable key only ever lived in a gitignored `.env.local`, and no service-role
  key was ever stored anywhere. The leftover `kindling-local-cli` access token still needs
  deleting by hand: Supabase exposes access-token management only in the dashboard.
- **Database passwords** were generated (`openssl rand`) and stored only in the gitignored
  `.env.supabase-db.local` on the machine that created the projects; moved to the owner's
  Google Password Manager on 2026-12-26.
- **Playwright timeouts raised** (test 90s, expect 15s). The extended critical path, now
  through Settings and Dissolve, takes about 45s against hosted infrastructure.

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

**Refined (2026-12-08, hardening pass): decision stands, wording narrowed.** The Free-tier
choice is kept, not re-litigated. Re-reading Supabase's docs before writing user-facing copy
showed the "zero server-side backups retained" phrasing claims more than we can prove:

- `supabase.com/docs/guides/platform/backups` says "We automatically back up all Pro, Team, and
  Enterprise Plan projects on a daily basis." It gives no retention for Free and tells Free
  projects to export their own data with `db dump`. So **we** have no restorable backup or PITR
  on Free, which is the part the old decision got right.
- A different Supabase docs page still says Free projects are backed up daily. Supabase also
  doesn't document whether it keeps infrastructure-level disaster-recovery copies or how long
  its request logs last. We can't verify "zero copies anywhere," so we don't claim it.
- Per the same backups page, database backups **don't include Storage objects**. And
  `dissolve_pod()` deletes only database rows: nothing removes `pod-media/{pod_id}/` files
  yet, although the 0001 migration comment says a dissolve "can delete the whole prefix."
  Nothing writes to `pod-media` this phase, so no data is left behind today. **Before any
  feature writes to `pod-media`**, the dissolve route must delete that prefix through the
  Storage API (deleting `storage.objects` rows in SQL doesn't delete the stored bytes).

What the copy now says (Dissolve Pod dialog in `components/dashboard/dissolve-pod-dialog.tsx`,
and the new draft `/privacy` page in `app/(marketing)/privacy/page.tsx`): Pods are deleted from
the live database immediately; **we** keep no backups or PITR we could restore from; our hosts'
own logs and disaster-recovery copies are outside our access and expire on their schedule. This
is option (a), "near-zero, disclosed," on the cheapest setting: no window to shorten, because
none is enabled. The `/privacy` page is marked as a draft pending legal review.

Triggers to revisit, unchanged plus one: (1) `kindling-production` moves off Free, so a 7-day
daily-backup window appears and the copy must name it *before* the upgrade; (2) **move to
option (b)** (per-Pod key destruction on dissolve) before or with the first E2EE content type
(chat, voice notes, doodles); (3) the first feature that writes to `pod-media` must ship with
prefix deletion on dissolve.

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

## Hand-authored `lib/supabase/database.types.ts` (resolved 2026-12-08)

**Resolved:** regenerated from `kindling-staging`'s real schema with `supabase gen types`; the
hand-authored file is gone. Regenerating exposed the drift this section warned about, as 5
`tsc` errors:

- `pods.structure` and `profiles.theme_preference` are `text` plus a `CHECK` constraint, not
  Postgres enums, so the real type is `string`. The hand-written file claimed literal unions
  the database never guaranteed. Fixed by validating at the boundary with the shared Zod
  schemas (`podStructureSchema.parse`, `themePreferenceSchema.parse`) instead of widening the
  types. A bad value now fails loudly in the route handler rather than reaching the client
  typed as valid.
- `create_pod(p_anniversary_date)` has a SQL default, so the generator marks it optional, not
  nullable. The route now omits it instead of passing `null`.
- `update_pod(p_anniversary_date)` really does take `null` (it clears the anniversary), but
  `supabase gen types` types every function argument as non-null. A commented
  `as unknown as string` cast at that one call site covers it. Revisit if the generator gains
  nullable-argument support.

Original note, kept for history:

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

**Updated (2026-12-08), still not exercised with real providers:** no Google/Apple
credentials exist yet; registering them needs the user's own Google Cloud and Apple Developer
($99/yr) accounts. What changed in code this pass:

- `/auth/callback` now handles a failed code exchange (it previously ignored the error and
  redirected to `/dashboard` anyway). It also forwards a sanitized `?next=`, and the OAuth
  buttons pass the page's `next`, so a partner who taps "Continue with Google" from an invite's
  sign-up page comes back to `/join/[token]` instead of `/dashboard`. Without this, an OAuth
  invitee would have created their own Pod.
- Still **no `handle_new_user` trigger**. A new OAuth user has no `profiles` row until
  `StepProfile` runs. Both arrival paths now end at a profile step before anything needs the
  row: `/dashboard` 404s with no Pod and bounces to `/onboarding` step 1, and `/join/[token]`
  gates "Accept & join" on `StepProfile`. The staging e2e covers the email/password version of
  both paths. The OAuth version has the same code path after the callback, but that's
  reasoning, not a test.
- Each provider's redirect URI is `https://<ref>.supabase.co/auth/v1/callback`: staging
  `mwamgupwfwbuuswkvvxq`, production `qnjxuudteihckureqbte`. Google allows a separate OAuth
  client per environment, so register two. For Apple, use one Services ID per environment,
  both under the same App ID and team. Apple's client secret is a JWT that expires within 6
  months and must be regenerated.

## Avatars are served by the app, not by signed URLs (resolved in Phase 2.2)

Phase 1 stored a 1-year signed URL in `profiles.avatar_url`: a bearer credential that anyone
holding it could use, and that outlived a dissolve. Migration 0011 replaces it:

- `profiles.avatar_url` now holds the storage path (`{user}/avatar-{timestamp}.{ext}`). A
  CHECK constraint keeps it inside the owner's own folder; the migration converted existing
  signed URLs back to paths.
- Browsers load `/api/avatars/{user}`, which downloads the file with the *viewer's* session.
  A new storage policy, "pod-mates can view avatars", lets members of the same Pod read each
  other's files (via `shares_pod_with()`, `SECURITY DEFINER` to avoid RLS recursion).
  Leaving or dissolving the Pod ends access immediately.
- The response is `Cache-Control: private` and versioned by path (`?v=`), and every upload gets
  a new file name, so caching is safe. Uploads are limited to PNG/JPEG/WebP/GIF, ≤5 MB, and
  the route sends `nosniff` plus a sandbox CSP.

We chose a proxy over re-signing on read because a fresh signed URL changes on every
dashboard poll (the browser would re-download avatars constantly) and is still a bearer link.

## Presence is live (resolved in Phase 2.2)

The online dot is real now. While Kindling is open, `PresenceProvider` (in the app shell)
joins the **private** Realtime channel `pod-presence:{podId}` and tracks
`online` (tab visible) or `away` (tab hidden). Realtime authorises the join against two
policies on `realtime.messages` (migration 0011) that allow only members of that Pod. Nothing
is stored: presence ends when the app closes. The dashboard shows Online / Away / Offline.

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
