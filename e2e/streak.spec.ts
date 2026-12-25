import { test, expect } from "@playwright/test";
import {
  answerPrompt,
  createPod,
  dashboardJson,
  dbTarget,
  finishOnboarding,
  joinPod,
  newMember,
  pinTodayExpedition,
  runSql,
  streakCount,
} from "./helpers";

/**
 * Dual-key streak, end to end. One Pod (two sign-ups, to stay inside the
 * app's per-IP sign-up limit) covers:
 *   1. one member completes  -> no increment
 *   2. both complete         -> +1
 *   3. missed day + Flame Shield -> streak survives, shield is spent
 * Step 3 needs to rewrite history ("yesterday was missed"), which only SQL
 * can do; it runs when E2E_DB_TARGET is set (local in CI, staging ref by hand).
 */
test("dual-key streak: one key, both keys, and a Flame Shield day", async ({ browser }) => {
  test.setTimeout(240_000);
  const a = await newMember(browser);
  const b = await newMember(browser);

  try {
    const invite = await createPod(a.page, "Avery", "Couple");
    await joinPod(b.page, invite, "Sam");
    await finishOnboarding(a.page);
    await finishOnboarding(b.page);

    await test.step("one member completes -> no increment", async () => {
      await pinTodayExpedition(a.page, "sense-window-sounds");
      await answerPrompt(a.page, "A kettle, and rain on the skylight.");
      await expect(a.page.getByText("Answers stay hidden until everyone has shared")).toBeVisible();

      const count = await streakCount(a.page);
      await expect(count).toHaveText("0");
      const me = (await dashboardJson(a.page)).members.find((m) => m.displayName === "Avery")!;
      const partner = (await dashboardJson(a.page)).members.find((m) => m.displayName === "Sam")!;
      await expect(a.page.getByTestId(`today-key-${me.userId}`)).toHaveAttribute("data-completed", "true");
      await expect(a.page.getByTestId(`today-key-${partner.userId}`)).toHaveAttribute("data-completed", "false");
    });

    await test.step("both complete -> +1, and the answers are revealed", async () => {
      // B sees that A has gone, but not what A said.
      await b.page.goto("/explore");
      await expect(b.page.getByText("A kettle, and rain on the skylight.")).toHaveCount(0);
      await answerPrompt(b.page, "Seagulls and a bus braking.");
      await expect(b.page.getByText("A kettle, and rain on the skylight.")).toBeVisible();
      await expect(b.page.getByTestId("session-panel")).toHaveAttribute("data-state", "completed");

      await expect(await streakCount(b.page)).toHaveText("1");
      await expect(b.page.getByTestId("streak-tier")).toHaveText("Ember");
      await expect(await streakCount(a.page)).toHaveText("1");
    });

    await test.step("presence is live: online while open, offline once closed", async () => {
      // Both are on the Dashboard now (streakCount navigates there).
      await expect(a.page.getByTestId("presence")).toHaveText("Online", { timeout: 20_000 });
      await b.page.goto("about:blank");
      await expect(a.page.getByTestId("presence")).toHaveText("Offline", { timeout: 30_000 });
    });

    await test.step("missed day with a Flame Shield -> streak does not break", async () => {
      if (!dbTarget()) {
        test.info().annotations.push({
          type: "skipped-step",
          description: "Grace-day scenario needs E2E_DB_TARGET (local, or a staging project ref).",
        });
        return;
      }
      const podId = (await dashboardJson(a.page)).pod.id;
      // Rewind: streak 8 last counted the day before yesterday, shield in hand,
      // and today not yet played.
      runSql(`
        do $$
        declare
          v_pod uuid := '${podId}';
          v_today date := public._member_local_date(
            (select min(user_id::text)::uuid from public.pod_members where pod_id = v_pod), now());
        begin
          delete from public.pod_expedition_sessions where pod_id = v_pod and assigned_for = v_today;
          delete from public.pod_streak_completions where pod_id = v_pod and local_date = v_today;
          update public.pod_streaks set
            current_streak = 8, longest_streak = 8, grace_days_available = 1,
            grace_used_on = null, grace_granted_month = date_trunc('month', v_today)::date,
            last_incremented_at = v_today - 2
          where pod_id = v_pod;
        end $$;
      `);

      // Yesterday was missed, but the shield keeps the fire alive.
      await expect(await streakCount(a.page)).toHaveText("8");
      await expect(a.page.getByTestId("streak-tier")).toHaveText("Steady Flame");
      await expect(a.page.getByTestId("flame-shield")).toHaveAttribute("data-available", "1");

      await pinTodayExpedition(a.page, "sense-last-taste");
      await answerPrompt(a.page, "Cold toast, honestly.");
      await pinTodayExpedition(b.page, "sense-last-taste");
      await answerPrompt(b.page, "Mint tea.");

      await expect(await streakCount(a.page)).toHaveText("9");
      await expect(a.page.getByTestId("flame-shield")).toHaveAttribute("data-available", "0");
      await expect(a.page.getByTestId("flame-shield")).toContainText("Your Flame Shield covered");
    });
  } finally {
    await a.context.close();
    await b.context.close();
  }
});
