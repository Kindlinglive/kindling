import { NextResponse } from "next/server";
import { requireUser, notFound, unauthenticated, internalError } from "@/lib/api/route-helpers";
import { computeLocalTime } from "@/lib/time";
import type { DashboardResponse } from "@/lib/schemas/pod";
import { avatarSrc } from "@/lib/avatars";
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

  const [
    { data: pod, error: podError },
    { data: members, error: membersError },
    { data: streakRows, error: streakError },
    { data: keyRows, error: keysError },
    { data: podKey },
    { data: readRow },
  ] = await Promise.all([
    supabase.from("pods").select("*").eq("id", podId).single(),
    supabase
      .from("pod_members")
      .select("user_id, joined_at, profiles(display_name, avatar_url, pronouns, timezone)")
      .eq("pod_id", podId),
    supabase.rpc("pod_streak_status", { p_pod_id: podId }),
    supabase.rpc("pod_today_keys", { p_pod_id: podId }),
    supabase.from("pod_keys").select("public_key").eq("pod_id", podId).maybeSingle(),
    supabase.from("chat_reads").select("last_read_at").eq("pod_id", podId).eq("user_id", user.id).maybeSingle(),
  ]);

  if (podError || !pod) return internalError(podError?.message ?? "Pod not found.");
  if (membersError || !members) return internalError(membersError?.message ?? "Could not load members.");
  const streak = streakRows?.[0];
  if (streakError || !streak) return internalError(streakError?.message ?? "Could not load streak.");
  if (keysError || !keyRows) return internalError(keysError?.message ?? "Could not load today's keys.");

  // Unread chat from others since this member last opened Chat.
  const since = readRow?.last_read_at ?? "1970-01-01T00:00:00Z";
  const [{ count: unreadCount }, { data: doodle }] = await Promise.all([
    supabase
      .from("chat_messages")
      .select("id", { count: "exact", head: true })
      .eq("pod_id", podId)
      .gt("created_at", since)
      .or(`sender_id.is.null,sender_id.neq.${user.id}`),
    supabase
      .from("chat_messages")
      .select("id, sender_id, created_at")
      .eq("pod_id", podId)
      .eq("kind", "doodle")
      .neq("sender_id", user.id)
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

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
        avatarUrl: avatarSrc(m.user_id, profile?.avatar_url),
        pronouns: profile?.pronouns ?? null,
        timezone: profile?.timezone ?? "UTC",
        localTime: computeLocalTime(profile?.timezone ?? "UTC", now),
        joinedAt: m.joined_at,
      };
    }),
    podPublicKey: podKey?.public_key ?? null,
    streak: {
      podId,
      currentStreak: streak.current_streak,
      longestStreak: streak.longest_streak,
      graceDaysAvailable: streak.grace_days_available,
      // Generated RPC types mark these non-null, but SQL returns null when unset.
      graceUsedOn: (streak.grace_used_on as string | null) ?? null,
      lastIncrementedAt: (streak.last_incremented_at as string | null) ?? null,
      isAtRisk: streak.is_at_risk,
    },
    todayKeys: keyRows.map((k) => ({ userId: k.user_id, localDate: k.local_date, completed: k.completed })),
    chat: {
      unreadCount: unreadCount ?? 0,
      latestUnreadDoodle: doodle?.sender_id
        ? { messageId: doodle.id, senderId: doodle.sender_id, createdAt: doodle.created_at }
        : null,
    },
  };

  return NextResponse.json(response);
}
