import { describe, expect, it } from "vitest";
import { formatDuration, peaksFromSamples } from "@/lib/audio";

describe("peaksFromSamples", () => {
  it("normalizes peaks to 0..1 with the loudest slice at 1", () => {
    const s = new Float32Array(400);
    s[50] = 0.25; // slice 0
    s[350] = -1; // slice 3, negative amplitude still counts
    const peaks = peaksFromSamples(s, 4);
    expect(peaks).toHaveLength(4);
    expect(peaks[3]).toBe(1);
    expect(peaks[0]).toBe(0.5); // sqrt(0.25)
    expect(peaks[1]).toBe(0);
  });

  it("handles silence and empty input", () => {
    expect(peaksFromSamples(new Float32Array(0), 3)).toEqual([0, 0, 0]);
    expect(peaksFromSamples(new Float32Array(30), 3)).toEqual([0, 0, 0]);
  });
});

describe("formatDuration", () => {
  it("formats m:ss", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(59_600)).toBe("1:00");
    expect(formatDuration(7_000)).toBe("0:07");
  });
});
