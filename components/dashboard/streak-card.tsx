import { Check, Shield, ShieldCheck } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { PodMember, PodStreak, TodayKey } from "@/lib/schemas/pod";
import { daysBetween, streakTier, tierProgress, type StreakTier } from "@/lib/streak";
import { cn } from "@/lib/utils";

const FLAME_STYLE: Record<StreakTier["id"], { outer: string; inner: string; size: number; glow: string }> = {
  unlit: { outer: "#b8ab98", inner: "#e6dccd", size: 44, glow: "transparent" },
  ember: { outer: "#ff6b35", inner: "#ffd166", size: 52, glow: "rgba(255,107,53,0.25)" },
  steady: { outer: "#ff5a1f", inner: "#ffc94d", size: 60, glow: "rgba(255,107,53,0.35)" },
  hearth: { outer: "#e8431c", inner: "#ffb347", size: 68, glow: "rgba(255,140,60,0.45)" },
  cosmic: { outer: "#7b5cff", inner: "#7fe3ff", size: 76, glow: "rgba(123,92,255,0.45)" },
};

function FlameMark({ tier }: { tier: StreakTier }) {
  const s = FLAME_STYLE[tier.id];
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: 80, height: 80 }}
      aria-hidden="true"
    >
      <div className="absolute inset-2 rounded-full blur-xl" style={{ background: s.glow }} />
      <svg
        viewBox="0 0 64 80"
        width={s.size}
        height={(s.size * 80) / 64}
        className={cn("relative origin-bottom", tier.id !== "unlit" && "motion-safe:animate-[flicker_2.4s_ease-in-out_infinite]")}
      >
        <path
          d="M32 2C36 18 52 26 52 48a20 20 0 0 1-40 0c0-10 5-16 10-21 1 7 4 11 8 12-3-13 0-26 2-37z"
          fill={s.outer}
        />
        <path d="M32 40c3 6 10 9 10 18a10 10 0 0 1-20 0c0-6 4-9 6-14 1 3 2 4 4 5-1-4-1-7 0-9z" fill={s.inner} />
      </svg>
    </div>
  );
}

export function StreakCard({
  streak,
  todayKeys,
  members,
  currentUserId,
}: {
  streak: PodStreak;
  todayKeys: TodayKey[];
  members: PodMember[];
  currentUserId: string | undefined;
}) {
  const tier = streakTier(streak.currentStreak);
  const myToday = todayKeys.find((k) => k.userId === currentUserId)?.localDate ?? todayKeys[0]?.localDate;
  const shieldRecentlyUsed =
    streak.graceUsedOn && myToday ? daysBetween(streak.graceUsedOn, myToday) <= 7 : false;
  const allDone = todayKeys.length > 0 && todayKeys.every((k) => k.completed);

  return (
    <Card className="bg-gradient-to-br from-accent/40 to-surface" data-testid="streak-card">
      <CardHeader>
        <CardTitle>Campfire Streak</CardTitle>
        <span
          data-testid="streak-tier"
          data-tier={tier.id}
          className="rounded-full bg-surface/70 px-3 py-1 text-xs font-medium text-fg"
        >
          {tier.name}
        </span>
      </CardHeader>

      <div className="flex items-center gap-4">
        <FlameMark tier={tier} />
        <div className="min-w-0">
          <p className="font-serif text-4xl font-semibold text-fg">
            <span data-testid="streak-count">{streak.currentStreak}</span>
            <span className="ml-2 text-base font-normal text-muted-foreground">
              {streak.currentStreak === 1 ? "day" : "days"}
            </span>
          </p>
          {tier.next !== null && (
            <div className="mt-2 w-40">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.round(tierProgress(streak.currentStreak) * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {tier.next - streak.currentStreak} to {streakTier(tier.next).name}
              </p>
            </div>
          )}
          {streak.longestStreak > streak.currentStreak && (
            <p className="mt-1 text-xs text-muted-foreground">Longest: {streak.longestStreak} days</p>
          )}
        </div>
      </div>

      <div className="mt-5">
        <p className="text-xs font-medium text-muted-foreground">
          {allDone ? "Every key is in for today 🔥" : "Today's keys: everyone completes today's Expedition"}
        </p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {todayKeys.map((k) => {
            const m = members.find((x) => x.userId === k.userId);
            const name = k.userId === currentUserId ? "You" : (m?.displayName ?? "Someone");
            return (
              <li
                key={k.userId}
                data-testid={`today-key-${k.userId}`}
                data-completed={k.completed}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                  k.completed
                    ? "border-primary/40 bg-primary/10 text-fg"
                    : "border-dashed border-border text-muted-foreground"
                )}
              >
                {k.completed ? <Check className="h-3.5 w-3.5 text-primary" /> : <span className="h-3.5 w-3.5" />}
                {name}
              </li>
            );
          })}
        </ul>
      </div>

      <div
        className="mt-4 flex items-start gap-2 rounded-xl bg-surface/60 p-3 text-xs text-fg"
        data-testid="flame-shield"
        data-available={streak.graceDaysAvailable}
      >
        {streak.graceDaysAvailable > 0 ? (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        ) : (
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <div>
          <p className="font-medium">
            {streak.graceDaysAvailable > 0 ? "Flame Shield ready" : "No Flame Shield right now"}
          </p>
          <p className="text-muted-foreground">
            {shieldRecentlyUsed && streak.graceUsedOn
              ? `Your Flame Shield covered ${new Date(`${streak.graceUsedOn}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, so the streak lived on.`
              : streak.graceDaysAvailable > 0
                ? "If one day slips, the shield keeps your streak alive. It's used up automatically."
                : streak.currentStreak < 7
                  ? "Reach 7 days in a row to earn one, once a month."
                  : "You'll earn another one next month."}
          </p>
        </div>
      </div>

      {streak.isAtRisk && !allDone && streak.currentStreak > 0 && (
        <p className="mt-3 text-xs text-danger">
          The fire needs today&apos;s keys from everyone to keep going.
        </p>
      )}
    </Card>
  );
}
