import { describe, expect, it } from "vitest";
import { dashboardResponseSchema } from "@/lib/schemas/pod";
import { updateProfileSchema } from "@/lib/schemas/profile";
import { signUpSchema } from "@/lib/schemas/auth";

describe("dashboardResponseSchema", () => {
  it("accepts a well-formed dashboard payload", () => {
    const payload = {
      pod: {
        id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
        structure: "couple",
        anniversaryDate: "2020-01-01",
        createdAt: new Date().toISOString(),
        dissolvedAt: null,
      },
      members: [
        {
          userId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
          displayName: "Alex",
          avatarUrl: null,
          pronouns: null,
          timezone: "America/Chicago",
          localTime: "9:42 PM",
          joinedAt: new Date().toISOString(),
        },
      ],
      podPublicKey: "PUBKEY",
      streak: {
        podId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
        currentStreak: 4,
        longestStreak: 9,
        graceDaysAvailable: 1,
        graceUsedOn: null,
        lastIncrementedAt: "2024-01-01",
        isAtRisk: true,
      },
      todayKeys: [
        { userId: "3fa85f64-5717-4562-b3fc-2c963f66afa6", localDate: "2024-01-02", completed: false },
      ],
      chat: { unreadCount: 0, latestUnreadDoodle: null },
    };

    expect(dashboardResponseSchema.safeParse(payload).success).toBe(true);
  });

  it("rejects a payload with zero members", () => {
    const payload = {
      pod: {
        id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
        structure: "couple",
        anniversaryDate: null,
        createdAt: new Date().toISOString(),
        dissolvedAt: null,
      },
      members: [],
      streak: {
        podId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
        currentStreak: 0,
        graceDaysAvailable: 0,
        lastIncrementedAt: null,
      },
    };

    expect(dashboardResponseSchema.safeParse(payload).success).toBe(false);
  });
});

describe("updateProfileSchema", () => {
  it("allows a partial update", () => {
    expect(updateProfileSchema.safeParse({ pronouns: "they/them" }).success).toBe(true);
  });

  it("rejects an empty display name", () => {
    expect(updateProfileSchema.safeParse({ displayName: "" }).success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("rejects short passwords", () => {
    expect(signUpSchema.safeParse({ email: "a@b.com", password: "short" }).success).toBe(false);
  });

  it("rejects invalid emails", () => {
    expect(signUpSchema.safeParse({ email: "not-an-email", password: "longenough1" }).success).toBe(
      false
    );
  });
});
