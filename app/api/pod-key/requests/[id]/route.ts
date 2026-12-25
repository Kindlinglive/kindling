import { NextRequest, NextResponse } from "next/server";
import { requireUser, unauthenticated, pgErrorToResponse } from "@/lib/api/route-helpers";

/** Cancel (requester), consume (requester, after unlocking) or decline (any member). */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();
  const { error } = await supabase.rpc("delete_pod_key_request", { p_request_id: id });
  if (error) return pgErrorToResponse(error);
  return NextResponse.json({ ok: true });
}
