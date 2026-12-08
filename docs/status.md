# Kindling — Status

Last updated: 2026-12-08, end of the Phase 1 Hardening & Launch Readiness pass. Covers what's
implemented, what's deployed and verified on real staging/production infrastructure, what's
still open, and what each open item needs. See `/docs/decisions.md` for the *why* behind every
non-obvious call, and `/docs/setup.md` for how to run or deploy any of this yourself.

## Deployed URLs

| Environment | URL | Supabase project |
| --- | --- | --- |
| **Staging** (Vercel Preview) | <https://kindling-staging-app.vercel.app>, behind Vercel Deployment Protection (log into Vercel, or use the automation bypass, see setup.md) | `kindling-staging` · `mwamgupwfwbuuswkvvxq` |
| **Production** (Vercel Production) | <https://kindling-one-dun.vercel.app> | `kindling-production` · `qnjxuudteihckureqbte` |

Both projects are in Supabase org "Kindling", region eu-central-1, Free plan, with all four
migrations applied (`supabase migration list --remote` shows 0001–0004 on each). Vercel
project `kindling` is in team `kindling6`, with functions in `fra1`. The original dev project
(`fgqetqbrhhndmjwecgkr`) is now **personal scratch only, and paused**. See setup.md.

---

## 1. What's implemented

### Frontend (Next.js 16 App Router, TypeScript, Tailwind, shadcn/ui)

| Area | Files | Notes |
| --- | --- | --- |
| Marketing landing page | `app/(marketing)/page.tsx`, `components/marketing/*` | SSR, hero + four Micro-Expedition pillars |
| Privacy policy (draft) | `app/(marketing)/privacy/page.tsx` | **New.** Marked as a draft pending legal review. States the actual retention behavior (see §6) |
| Auth screens | `app/(auth)/{sign-up,sign-in,forgot-password,reset-password}/page.tsx` | Email/password + Google/Apple OAuth buttons. Submit buttons stay disabled until hydrated; `?next=` sanitized |
| Auth callback | `app/auth/callback/route.ts` | Every emailed/OAuth link lands here: exchanges the code, handles failure, forwards a safe `next` |
| Onboarding wizard | `app/(app)/onboarding/page.tsx`, `components/onboarding/*` | 4 steps; resumable, derives current step from server state (`lib/onboarding.ts`) |
| Dashboard | `app/(app)/(shell)/dashboard/page.tsx`, `components/dashboard/*` | Partner presence card (array-based), streak card |
| Settings | `app/(app)/(shell)/settings/page.tsx` | Profile, anniversary, roster, theme, Dissolve Pod. The dialog now states retention honestly and links to `/privacy` |
| Explore / Chat | `app/(app)/(shell)/{explore,chat}/page.tsx` | "Coming soon" stubs |

### Backend, database, E2EE

Unchanged in shape from the foundation build: route handlers in `app/api/` via
`lib/api/route-helpers.ts` + Zod schemas in `lib/schemas/`; four migrations in
`supabase/migrations/`; `SECURITY DEFINER` functions for every mutation; per-Pod `crypto_box`
keypair in `lib/crypto.ts`. `lib/supabase/database.types.ts` is now **generated from
staging's real schema**; the hand-authored version is gone.

### Tests & CI

- `test/*.test.ts` (Vitest, **22 tests**): schemas, onboarding steps, time, mocked Pod-isolation
  route tests, and new `safe-next.test.ts` (open-redirect guard).
- `e2e/onboarding-join-dashboard.spec.ts` (Playwright, two browser contexts): **extended to the
  full critical path**: sign-up → onboarding → invite → join → both dashboards → Settings
  roster → Dissolve (with the new retention copy) → partner bounced to onboarding.
- `e2e/oauth-redirect.spec.ts` (**new**, 4 tests): Google/Apple buttons reach Supabase
  `/authorize` with the right provider and a `redirect_to` of `/auth/callback?next=…`; the
  callback rejects a bad code and never redirects off-site.
- `supabase/tests/rls_default_deny.sql` (pgTAP): **fixed**. It had never actually passed (see §3).
- `.github/workflows/ci.yml`: unchanged. Lint/typecheck/unit, plus a job that runs a local
  Supabase stack, pgTAP, build, and Playwright.

---

## 2. What's been verified, and where

| Check | Result | Against |
| --- | --- | --- |
| `npm run lint` / `typecheck` / `test` / `build` | ✅ clean, 22/22 unit tests | local, generated types from staging |
| `npm run test:e2e`, full suite (5 tests) | ✅ 5/5 | **live staging URL** (`PLAYWRIGHT_BASE_URL` + bypass secret) |
| Critical path e2e, repeated | ✅ 2/2 and 3/3 consecutive runs | live staging |
| Critical path e2e, locally built server | ✅ | `next build && next start` → staging Supabase |
| pgTAP RLS suite | ✅ 3/3; negative control fails as expected; rollback leaves nothing behind | **staging Postgres** (rolled-back transaction, see setup.md) |
| Production smoke | ✅ `/`, `/privacy`, `/sign-up`, `/sign-in` return 200 in `fra1`; privacy copy served | live production URL |
| Production sign-up | ⚠️ sends a confirmation email (custom SMTP needed, see §4) | live production API |
| Git history secret scan | ✅ no JWTs or `sb_` keys ever committed; only `.env.example` ever tracked | `git log -p --all` |

**"Manual" verification of the critical path was done by automation, not by hand.** No
browser could be driven interactively this session (the Chrome extension wasn't connected).
The extended Playwright spec covers every step a manual click-through would have, including
Settings and Dissolve, against the real staging deployment. A human pass through staging is
still worth doing for look and feel.

**Not verified:** a green CI run on GitHub (no authenticated `gh` access, see §4) and OAuth
with real provider credentials (see §4).

---

## 3. Bugs found and fixed

### This pass (2026-12-08): found only by running against hosted infrastructure

Full detail in decisions.md, "Bugs only found by running against hosted staging".

1. **Signed-out invitees were bounced off their invite**: the join page's profile fetch 401'd,
   and the global handler sent them to plain `/sign-in`.
2. **The sign-up/sign-in `push` + `refresh` race** sent new partners to `/dashboard` instead of
   their invite.
3. **A submit before hydration** reloaded the page and dropped `?next=`.
4. **Emailed auth links (confirmation, password reset) never exchanged their code**, and the
   OAuth callback ignored errors.
5. **Open redirect** via `?next=https://…` on sign-in.
6. **The e2e URL assertions matched query strings**, which hid #1–#3.
7. **The pgTAP suite had never passed** (`bigint` vs `integer` in test 2), so CI's
   `supabase-and-e2e` job can't have been green before this fix.
8. **Type drift** exposed by generating types: CHECK-constrained text columns typed as literal
   unions, plus RPC argument nullability. Fixed with boundary Zod validation.

### Foundation build (2026-09-21)

RLS self-recursion on `pod_members`; migration statement ordering; Zod `.datetime()` vs
Postgres offsets; join-before-profile foreign key; dashboard presence card showing yourself.
See decisions.md.

---

## 4. Open items

| Item | Status | What closes it |
| --- | --- | --- |
| **CI run not confirmed green** | The pgTAP fix and everything above are committed locally. `gh` is still not authenticated on this machine, so the Actions tab couldn't be checked, and before this pass the pgTAP job *couldn't* have passed (§3 #7) | Run `gh auth login` (or open the Actions tab) after pushing, and record the actual run URL here |
| **Custom SMTP for production** | Launch blocker. Production has "Confirm email" on, and Supabase's built-in mailer only delivers to org members (rate-limited) | Pick a provider and sending domain, then configure it in Supabase → `kindling-production` → Authentication → Emails → SMTP |
| **Google + Apple OAuth unverified end-to-end** | Code path hardened and redirect leg automated (§1). No provider apps registered | Register a Google OAuth client per environment and an Apple Services ID per environment (Developer Program, $99/yr). Redirect URI `https://<ref>.supabase.co/auth/v1/callback`. Enter the credentials under Authentication → Providers. Then sign in through staging and confirm a `profiles` row appears after the profile step |
| **Vercel ↔ GitHub not connected** | Deploys are CLI-only; the Vercel GitHub app has no access to the `Kindlinglive` org | Install github.com/apps/vercel on the org, then `npx vercel git connect` |
| **Leftover `kindling-local-cli` access token** | Supabase exposes token management only in the dashboard | Delete it at supabase.com/dashboard/account/tokens |
| **DB passwords on one machine** | In gitignored `.env.supabase-db.local` | Move them into a password manager |
| **`pod-media` not cleaned up on dissolve** | No data leaks today: nothing writes to `pod-media` yet | Must ship with the first feature that writes there (decisions.md, backup retention) |
| **Trio/Custom Pods UI-only** | Only Couple invite/join is verified | Phase 2 |
| **No multi-device E2EE key sync** | Deliberate scope cut | Before any encrypted content type ships |
| **Avatar 1-year signed URLs** | Fine for avatars. **Now flagged in code** (`step-profile.tsx`, `lib/crypto.ts`) as not to be copied for E2EE content | Re-sign on read when voice notes/doodles ship |
| **Rate limiting fails open** | Deliberate | No action |

---

## 5. Explicitly out of scope (unchanged)

Real streak logic, the Explore library, chat, voice notes, doodles, push notifications,
billing.

---

## 6. Decisions made this pass

All recorded in decisions.md. In short:

1. **Backup retention:** the Free-tier decision stands (we have no restorable backups or PITR),
   but the copy now says only what we can prove. The Dissolve dialog and `/privacy` disclose that
   the hosts' own logs and disaster-recovery copies are outside our access. Move to per-Pod key
   destruction (option b) before or with the first E2EE content type.
2. **Staging = Vercel Preview**, deployed via CLI, aliased to `kindling-staging-app.vercel.app`,
   kept behind Deployment Protection.
3. **Publishable keys** (`sb_publishable_…`), scoped per environment. Functions pinned to `fra1`.
4. **Email confirmation** off on staging, on in production (SMTP is the launch blocker).
5. **No dev-key rotation needed**: the history scan was clean.

## 7. Before starting Phase 2

1. Push, then confirm a green CI run and record its URL in §4.
2. Configure production SMTP.
3. Register the OAuth apps and verify Google and Apple sign-in on staging, then production.
4. Connect Vercel to GitHub.
5. Then Phase 2: dual-key streak logic, Trio/Custom completion, Explore library.
