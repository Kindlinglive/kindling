# Kindling — Status

Last updated: 2026-12-25, **Phase 2.2** (closing open items after Phase 2: Streak, Explore & Chat Media). Covers what's
implemented, what's verified and where, what's open, and what each open item needs. The *why*
behind every non-obvious call is in `/docs/decisions.md`; how to run or deploy any of this is
in `/docs/setup.md`.

## Deployed URLs

| Environment | URL | Supabase project | Migrations |
| --- | --- | --- | --- |
| **Staging** (Vercel Preview) | <https://kindling-staging-app.vercel.app>, behind Vercel Deployment Protection | `kindling-staging` · `mwamgupwfwbuuswkvvxq` | **0001–0010** (0011 written, not yet applied: projects paused) |
| **Production** (Vercel Production) | <https://kindling-one-dun.vercel.app> | `kindling-production` · `qnjxuudteihckureqbte` | **0001–0010** (Phase 2 + 2.1 released 2026-12-09; 0011 pending) |

Both projects: Supabase org "Kindling", eu-central-1, Free plan. Vercel project `kindling`
in team `kindling6`, functions in `fra1`. The dev project (`fgqetqbrhhndmjwecgkr`) is
personal scratch and paused.

---

## 1. What's implemented

### Phase 2 (this pass)

| Area | Where | Notes |
| --- | --- | --- |
| **E2EE content + key recovery** | `lib/e2ee.ts`, `lib/pod-key.ts`, `components/pod-key/*` | XChaCha20-Poly1305 under a key derived from the Pod key. Every ciphertext is bound to Pod, field and row (AD). The recovery code (53 chars, checksummed) is in Settings → "Your Pod key" behind a warning. Restore works by recovery code or invite link, and is verified against the Pod's public key before anything is stored. Every encrypted screen sits behind `PodKeyGate`. Shipped before any encrypted content, as required |
| **Write-once Pod key** | migration 0008, `lib/hooks/use-invite-link.ts` | Onboarding no longer regenerates/overwrites the key. The server refuses a different key |
| **Dual-key streak** | migration 0005, `components/dashboard/streak-card.tsx`, `lib/streak.ts` | A day counts when **every** member completes it on **their own local date**. Flame Shield: earned at 7 days (max one, once a month), covers one missed day, shown in the card ("ready" / "covered Tuesday…"). Tiers: Ember 1–6, Steady Flame 7–29, The Hearth 30–99, Cosmic Flame 100+. Per-member "today's keys" chips |
| **Explore** | migrations 0006 + 0009, `app/api/explore/*`, `components/explore/*` | `micro_expeditions` with 20 seeded expeditions, 5 per pillar. One generic session mechanic over 4 types: prompt, quiz (one answers, the others guess, tally), debate/story (live, turn-based), skill challenge (steps, then confirm). Daily assignment rotates pillars with a 21-day repeat window. Today's Expedition can be swapped before anyone starts. Library: search, a carousel per pillar, Randomize Dice. Each contribution is that member's streak key |
| **Chat** | migration 0007, `app/api/chat/*`, `components/chat/*`, `lib/hooks/chat.ts` | Encrypted text over Supabase Realtime, with 15 s polling as a fallback. **Voice notes** (≤60 s): encrypted client-side, uploaded to the private `pod-media` bucket, fetched with the member's own session (**no signed URLs**), glowing animated waveform from peaks computed on the sender's device. **Doodles**: vector sketchpad, encrypted in the row, rendered as SVG. **Activity cards** appear when an Expedition completes and expand to the revealed answers |
| **Doodle delivery** | `components/dashboard/today-cards.tsx` | "New doodle from …" card on the Dashboard, plus an unread-messages card. A home-screen widget isn't possible from a web app, see decisions.md |
| **Limits** | migration 0007 | Text ≤4,000 chars; doodle ≤150 KB ciphertext; voice ≤1.5 MB (bucket hard cap 2 MB); ≤30 voice notes per member per hour; ≤200 MB of media per Pod; ≤60 messages per member per minute |
| **Trio** | Settings → "Invite another member", `e2e/trio.spec.ts` | Onboarding moves on after the second member; the third is invited from Settings with the *same* Pod key. Streak needs all three; quiz: one answers, both others guess |
| **Dissolve** | `app/api/pods/[id]/dissolve/route.ts` | Membership checked first, then Pod media deleted from Storage, then rows. Devices then forget the Pod key |
| Dashboard | `app/(app)/(shell)/dashboard/page.tsx` | Streak card, today's Expedition CTA, chat/doodle nudge, presence |

### Phase 2.1 (same day, after the first production test)

- **One-tap key sharing**: a device without the key taps "Ask … to unlock", and a member taps
  "Share key" on the banner. The key is sealed to that device; the server can't read it. Plus
  "Email it to myself" (via your own mail app) and "Start a new key" while nothing is encrypted
  yet. Migration 0010; see decisions.md "Phase 2.1".
- **Expeditions play as games**: start → play → waiting → reveal, lettered quiz cards, step-by-step
  skills with timers, an animated box-breathing guide, and a 5 s refresh while waiting.

### Phase 2.2 (2026-12-25)

- **Avatars without bearer URLs**: stored as storage paths, served by `/api/avatars/{user}` with
  the viewer's session; Pod-mates can read each other's avatars, nobody else can. Migration 0011.
- **Live presence**: Online / Away / Offline on the Dashboard, over a private, members-only
  Realtime channel. Migration 0011.
- **Custom Pods productised**: "a family or friend group, up to 6 of you"; stale "Trio and
  Custom are on the way" copy removed. pgTAP covers the 6-member cap.

### From earlier phases (unchanged)

Marketing page, privacy draft, auth (email/password, Google/Apple buttons shown only when the
provider is enabled), auth callback, resumable onboarding, Settings, Dissolve. Route handlers
in `app/api/` use the caller's own session, plus `SECURITY DEFINER` RPCs for every mutation.
Types are generated from staging (`lib/supabase/database.types.ts`).

### Tests & CI

- **Vitest, 50 tests** (adds `avatars.test.ts`; 46 at Phase 2 release): adds `e2ee.test.ts` (round trips, AD binding, wrong key/tamper,
  binary blobs, recovery code incl. typo detection), `streak.test.ts` (tiers),
  `audio.test.ts` (waveform peaks).
- **pgTAP, 5 suites** (adds `pods_avatars.sql`: Custom cap, avatar visibility, own-folder paths): `rls_default_deny.sql` (now 11 tables, generic "every public table has
  RLS"), `streak.sql` (20 assertions incl. the cross-midnight case and Trio), `pod_keys.sql`
  (write-once key), `explore.sql` (no peeking before the reveal; progress metadata).
- **Playwright, 9 tests** (adds `key-sharing.spec.ts`; `streak.spec.ts` now also checks live presence): `streak.spec.ts` (one key: no increment → both keys: +1 → missed
  day with a Flame Shield: streak survives, shield spent), `trio.spec.ts` (three contexts:
  invite/join incl. Settings invite, streak, quiz, chat text/voice/doodle, no signed URLs,
  dissolve empties Storage), plus the existing smoke and OAuth tests.
- CI (`.github/workflows/ci.yml`) runs the local-stack job with `E2E_DB_TARGET=local`, so the
  grace-day step runs there too.

---

## 2. What's been verified, and where (2026-12-09)

| Check | Result | Against |
| --- | --- | --- |
| `npm run lint` / `typecheck` | ✅ clean | local |
| `npm run test` | ✅ 46/46 | local |
| `npm run build` | ✅ | local, and the Vercel build of every staging deploy |
| pgTAP (`scripts/pgtap-remote.sh`) | ✅ 4/4 suites | **staging Postgres**, inside a rolled-back transaction |
| `npm run test:e2e` | ✅ **8/8**, incl. grace-day SQL step and dissolve→Storage check | **live staging deployment** (`E2E_DB_TARGET` = staging ref) |
| Production release | ✅ migrations 0005–0009 applied (dry run first), 20 expeditions present, app deployed; `/`, `/sign-up` 200 | live production |

Not verified: a green GitHub Actions run (no authenticated `gh` here) and real-device voice
recording outside Chromium (the e2e uses Chromium's fake microphone; Safari records
`audio/mp4`, which the recorder supports but no test covers).

---

## 3. Bugs found and fixed this pass

1. **Invitees who signed up through an invite link joined without the Pod key**: the `#k=`
   fragment was lost on the `/sign-up` detour. Pre-existing, harmless until content was
   encrypted. Fixed via per-tab `sessionStorage`; e2e now asserts every joiner has a key.
2. **Onboarding regenerated and overwrote the Pod key** on every handshake visit, and the
   server accepted any overwrite. Fixed in the client and by migration 0008.
3. **Dissolve would have left voice notes in Storage.** It now deletes media first, and
   checks membership before touching Storage.

Earlier passes: see decisions.md.

---

## 4. Open items

| Item | Status | What closes it |
| --- | --- | --- |
| **Supabase projects paused** | Free plan paused staging and production after a week idle (found 2026-12-25) | Restore both in the dashboard, apply 0011 (staging, test, then production), redeploy. Upgrade to Pro to stop auto-pausing |
| **Push to GitHub** | Phase 2, 2.1 and 2.2 commits are local only | Push `main`, then confirm CI green |
| **CI run not confirmed green** | `gh` not authenticated on this machine | `gh auth login` or the Actions tab, record the run URL here |
| **Custom SMTP for production** | Launch blocker (unchanged) | Configure a provider under Authentication → Emails → SMTP |
| **Google + Apple OAuth** | Buttons hidden until enabled (unchanged) | Register provider apps, enter credentials in the Supabase dashboard |
| **Vercel ↔ GitHub** | CLI deploys only | Install the Vercel GitHub app on the org, `npx vercel git connect` |
| **Leftover `kindling-local-cli` token; DB passwords on one machine** | Unchanged | Dashboard token page; password manager |
| **Losing every device = losing the Pod's history** | By design (E2EE, no server escrow) | Explained in Settings → "Your Pod key". Revisit only with a passphrase-wrapped escrow (decisions.md) |
| **Custom Pods (4–6)** | Productised; cap covered by pgTAP | A 4-browser e2e if Custom gets its own features |

---

## 5. Explicitly out of scope

Monetization, push notifications, home-screen widgets (impossible on the web; doodles are
delivered in-app instead).
