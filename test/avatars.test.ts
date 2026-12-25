import { describe, expect, it } from "vitest";
import { avatarSrc } from "@/lib/avatars";
import { avatarPathSchema } from "@/lib/schemas/profile";

const USER = "0b6f3c4e-1a2b-4c3d-8e9f-0123456789ab";

describe("avatars", () => {
  it("serves avatars from our own route, versioned by path", () => {
    expect(avatarSrc(USER, `${USER}/avatar-1.png`)).toBe(
      `/api/avatars/${USER}?v=${encodeURIComponent(`${USER}/avatar-1.png`)}`
    );
    expect(avatarSrc(USER, null)).toBeNull();
  });

  it("accepts only plain storage paths, never URLs or traversal", () => {
    expect(avatarPathSchema.safeParse(`${USER}/avatar-1.png`).success).toBe(true);
    expect(avatarPathSchema.safeParse("https://example.com/a.png").success).toBe(false);
    expect(avatarPathSchema.safeParse(`${USER}/../other/a.png`).success).toBe(false);
    expect(avatarPathSchema.safeParse(`${USER}/a/b.png`).success).toBe(false);
  });
});
