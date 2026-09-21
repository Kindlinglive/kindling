import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
} from "@/lib/api/route-helpers";
import { createInviteSchema } from "@/lib/schemas/pod";

export async function POST(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data, error } = await supabase.rpc("create_pod_invite", {
    p_pod_id: parsed.data.podId,
  });

  if (error) return pgErrorToResponse(error);

  const origin = request.nextUrl.origin;

  return NextResponse.json({
    token: data.token,
    expiresAt: data.expires_at,
    joinUrl: `${origin}/join/${data.token}`,
  });
}
