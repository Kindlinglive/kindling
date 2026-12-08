import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  notFound,
  validationFailed,
  pgErrorToResponse,
  internalError,
} from "@/lib/api/route-helpers";
import { updatePodSchema } from "@/lib/schemas/pod";

export async function PATCH(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = updatePodSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data: membership, error: membershipError } = await supabase
    .from("pod_members")
    .select("pod_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (membershipError) return internalError(membershipError.message);
  if (!membership) return notFound("You don't have a Pod yet.");

  const { data, error } = await supabase.rpc("update_pod", {
    p_pod_id: membership.pod_id,
    // null clears the anniversary. `supabase gen types` can't express nullable
    // function args (it types every arg as non-null), hence the cast.
    p_anniversary_date: (parsed.data.anniversaryDate ?? null) as unknown as string,
  });

  if (error) return pgErrorToResponse(error);

  return NextResponse.json({
    pod: {
      id: data.id,
      structure: data.structure,
      anniversaryDate: data.anniversary_date,
      createdAt: data.created_at,
      dissolvedAt: data.dissolved_at,
    },
  });
}
