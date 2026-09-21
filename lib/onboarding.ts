import type { Profile } from "@/lib/schemas/profile";
import type { DashboardResponse } from "@/lib/schemas/pod";
import { podMaxMembers } from "@/lib/pod";

export type OnboardingStep = 1 | 2 | 3 | 4 | "done";

/**
 * Onboarding is resumable because each step's data is persisted to the
 * server the moment it's entered (profile upsert, Pod creation, Pod update)
 * -- so the current step is just derived from server state on load rather
 * than tracked in a separate progress table. See /docs/decisions.md.
 */
export function resolveOnboardingStep(
  profile: Profile | null | undefined,
  dashboard: DashboardResponse | null | undefined
): OnboardingStep {
  if (!profile) return 1;
  if (!dashboard) return 2;
  // Only require a second member to have joined (not every Trio slot) before
  // moving on -- Trio/Custom aren't fully functional this phase either way.
  if (dashboard.members.length < 2 && dashboard.members.length < podMaxMembers(dashboard.pod.structure)) {
    return 3;
  }
  if (!dashboard.pod.anniversaryDate) return 4;
  return "done";
}
