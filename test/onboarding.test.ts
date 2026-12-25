import { describe, expect, it } from "vitest";
import { resolveOnboardingStep } from "@/lib/onboarding";
import { podMaxMembers } from "@/lib/pod";
import type { Profile } from "@/lib/schemas/profile";
import type { DashboardResponse } from "@/lib/schemas/pod";

const profile: Profile = {
  id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  displayName: "Alex",
  avatarUrl: null,
  pronouns: null,
  timezone: "UTC",
  themePreference: "system",
  createdAt: new Date().toISOString(),
};

function dashboard(overrides: Partial<DashboardResponse>): DashboardResponse {
  return {
    pod: {
      id: "pod-1",
      structure: "couple",
      anniversaryDate: null,
      createdAt: new Date().toISOString(),
      dissolvedAt: null,
    },
    members: [
      {
        userId: "1",
        displayName: "Alex",
        avatarUrl: null,
        pronouns: null,
        timezone: "UTC",
        localTime: "1:00 PM",
        joinedAt: new Date().toISOString(),
      },
    ],
    podPublicKey: null,
    streak: {
      podId: "pod-1",
      currentStreak: 0,
      longestStreak: 0,
      graceDaysAvailable: 0,
      graceUsedOn: null,
      lastIncrementedAt: null,
      isAtRisk: false,
    },
    todayKeys: [],
    chat: { unreadCount: 0, latestUnreadDoodle: null },
    ...overrides,
  };
}

describe("resolveOnboardingStep", () => {
  it("routes to step 1 with no profile", () => {
    expect(resolveOnboardingStep(null, null)).toBe(1);
  });

  it("routes to step 2 once profile exists but no Pod", () => {
    expect(resolveOnboardingStep(profile, null)).toBe(2);
  });

  it("routes to step 3 while waiting for a second member", () => {
    expect(resolveOnboardingStep(profile, dashboard({}))).toBe(3);
  });

  it("routes to step 4 once a second member has joined and no anniversary is set", () => {
    const data = dashboard({
      members: [
        ...dashboard({}).members,
        {
          userId: "2",
          displayName: "Sam",
          avatarUrl: null,
          pronouns: null,
          timezone: "UTC",
          localTime: "1:00 PM",
          joinedAt: new Date().toISOString(),
        },
      ],
    });
    expect(resolveOnboardingStep(profile, data)).toBe(4);
  });

  it("resolves to done once anniversary is set and enough members have joined", () => {
    const data = dashboard({
      members: [
        ...dashboard({}).members,
        {
          userId: "2",
          displayName: "Sam",
          avatarUrl: null,
          pronouns: null,
          timezone: "UTC",
          localTime: "1:00 PM",
          joinedAt: new Date().toISOString(),
        },
      ],
    });
    data.pod.anniversaryDate = "2020-01-01";
    expect(resolveOnboardingStep(profile, data)).toBe("done");
  });
});

describe("podMaxMembers", () => {
  it("caps couples at 2, trios at 3, and custom at 6", () => {
    expect(podMaxMembers("couple")).toBe(2);
    expect(podMaxMembers("trio")).toBe(3);
    expect(podMaxMembers("custom")).toBe(6);
  });
});
