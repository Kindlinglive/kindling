import { Flame } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { PodStreak } from "@/lib/schemas/pod";

/** Renders against a real pod_streaks row; increment logic ships in a later phase. */
export function StreakCard({ streak }: { streak: PodStreak }) {
  return (
    <Card className="bg-gradient-to-br from-accent/40 to-surface">
      <CardHeader>
        <CardTitle>Campfire Streak</CardTitle>
        <Flame className="h-6 w-6 text-primary" />
      </CardHeader>
      <p className="font-serif text-4xl font-semibold text-fg">{streak.currentStreak}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {streak.currentStreak === 1 ? "day" : "days"} kept alive together
        {streak.graceDaysAvailable > 0 && ` · ${streak.graceDaysAvailable} grace day(s) left`}
      </p>
    </Card>
  );
}
