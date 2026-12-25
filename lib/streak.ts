/** Visual tiers for the Campfire Streak (Phase 2 spec). */
export type StreakTier = {
  id: "unlit" | "ember" | "steady" | "hearth" | "cosmic";
  name: string;
  /** First day count of this tier. */
  from: number;
  /** First day count of the next tier, or null at the top. */
  next: number | null;
};

const TIERS: StreakTier[] = [
  { id: "unlit", name: "Waiting for a spark", from: 0, next: 1 },
  { id: "ember", name: "Ember", from: 1, next: 7 },
  { id: "steady", name: "Steady Flame", from: 7, next: 30 },
  { id: "hearth", name: "The Hearth", from: 30, next: 100 },
  { id: "cosmic", name: "Cosmic Flame", from: 100, next: null },
];

export function streakTier(days: number): StreakTier {
  const d = Math.max(0, Math.floor(days));
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (d >= TIERS[i].from) return TIERS[i];
  }
  return TIERS[0];
}

/** 0..1 progress through the current tier (1 at the top tier). */
export function tierProgress(days: number): number {
  const t = streakTier(days);
  if (t.next === null) return 1;
  return (days - t.from) / (t.next - t.from);
}

/** Whole days between two ISO dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
