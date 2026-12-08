import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-next";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths, including query strings", () => {
    expect(safeNextPath("/join/abc123", "/dashboard")).toBe("/join/abc123");
    expect(safeNextPath("/onboarding?step=2", "/dashboard")).toBe("/onboarding?step=2");
  });

  it("falls back when missing or empty", () => {
    expect(safeNextPath(null, "/dashboard")).toBe("/dashboard");
    expect(safeNextPath(undefined, "/onboarding")).toBe("/onboarding");
    expect(safeNextPath("", "/dashboard")).toBe("/dashboard");
  });

  it("rejects anything that could leave the origin", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "dashboard",
      "/%2F%2Fevil.example",
    ]) {
      expect(safeNextPath(bad, "/dashboard")).toBe("/dashboard");
    }
  });
});
