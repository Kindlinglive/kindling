import { describe, expect, it } from "vitest";
import { daysBetween, streakTier, tierProgress } from "@/lib/streak";

describe("streakTier", () => {
  it.each([
    [0, "unlit"],
    [1, "ember"],
    [6, "ember"],
    [7, "steady"],
    [29, "steady"],
    [30, "hearth"],
    [99, "hearth"],
    [100, "cosmic"],
    [1000, "cosmic"],
  ])("%i days -> %s", (days, id) => {
    expect(streakTier(days).id).toBe(id);
  });

  it("names match the spec", () => {
    expect([1, 7, 30, 100].map((d) => streakTier(d).name)).toEqual([
      "Ember",
      "Steady Flame",
      "The Hearth",
      "Cosmic Flame",
    ]);
  });
});

describe("tierProgress", () => {
  it("measures progress within a tier", () => {
    expect(tierProgress(1)).toBe(0);
    expect(tierProgress(4)).toBe(0.5);
    expect(tierProgress(150)).toBe(1);
  });
});

describe("daysBetween", () => {
  it("counts calendar days, across a month boundary", () => {
    expect(daysBetween("2026-01-30", "2026-02-02")).toBe(3);
  });
});
