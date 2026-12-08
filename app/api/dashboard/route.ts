import { NextResponse } from "next/server";
import { requireUser, notFound, unauthenticated, internalError } from "@/lib/api/route-helpers";
import { computeLocalTime } from "@/lib/time";
import type { DashboardResponse } from "@/lib/schemas/pod";
import { podStructureSchema } from "@/lib/schemas/common";

export async function GET() {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data: membership, error: membershipError } = await supabase
    .from("pod_members")
    .select("pod_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (membershipError) return internalError(membershipError.message);
  // No Pod yet -> 404, not 500, so the frontend routes the user back into onboarding.
  if (!membership) return notFound("You don't have a Pod yet.");

  const podId = membership.pod_id;

  const [{ data: pod, error: podError }, { data: members, error: membersError }, { data: streak, error: streakError }] =
    await Promise.all([
      supabase.from("pods").select("*").eq("id", podId).single(),
      supabase
        .from("pod_members")
        .select("user_id, joined_at, profiles(display_name, avatar_url, pronouns, timezone)")
        .eq("pod_id", podId),
      supabase.from("pod_streaks").select("*").eq("pod_id", podId).single(),
    ]);

  if (podError || !pod) return internalError(podError?.message ?? "Pod not found.");
  if (membersError || !members) return internalError(membersError?.message ?? "Could not load members.");
  if (streakError || !streak) return internalError(streakError?.message ?? "Could not load streak.");

  const now = new Date();

  const response: DashboardResponse = {
    pod: {
      id: pod.id,
      // Column is text + CHECK constraint, so generated types say `string`.
      structure: podStructureSchema.parse(pod.structure),
      anniversaryDate: pod.anniversary_date,
      createdAt: pod.created_at,
      dissolvedAt: pod.dissolved_at,
    },
    members: members.map((m) => {
      const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      return {
        userId: m.user_id,
        displayName: profile?.display_name ?? "Someone",
        avatarUrl: profile?.avatar_url ?? null,
        pronouns: profile?.pronouns ?? null,
        timezone: profile?.timezone ?? "UTC",
        localTime: computeLocalTime(profile?.timezone ?? "UTC", now),
        joinedAt: m.joined_at,
      };
    }),
    streak: {
      podId: streak.pod_id,
      currentStreak: streak.current_streak,
      graceDaysAvailable: streak.grace_days_available,
      lastIncrementedAt: streak.last_incremented_at,
    },
  };

  return NextResponse.json(response);
}
