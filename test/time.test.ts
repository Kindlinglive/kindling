import { describe, expect, it } from "vitest";
import { computeLocalTime } from "@/lib/time";

describe("computeLocalTime", () => {
  it("formats a fixed instant in a specific timezone", () => {
    const noonUtc = new Date("2024-06-01T12:00:00Z");
    expect(computeLocalTime("UTC", noonUtc)).toBe("12:00 PM");
  });

  it("falls back to UTC for an invalid timezone instead of throwing", () => {
    const noonUtc = new Date("2024-06-01T12:00:00Z");
    expect(() => computeLocalTime("Not/AZone", noonUtc)).not.toThrow();
    expect(computeLocalTime("Not/AZone", noonUtc)).toBe("12:00 PM");
  });
});
