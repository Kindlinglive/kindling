import { NextResponse } from "next/server";
import { requireUser, unauthenticated, pgErrorToResponse, internalError } from "@/lib/api/route-helpers";
import { loadSessionView } from "@/lib/api/explore";

/** Today's Expedition for the caller's Pod (created on first request of their local day). */
export async function GET() {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data: session, error } = await supabase.rpc("get_today_session");
  if (error) return pgErrorToResponse(error);
  if (!session) return internalError("No session returned.");

  const result = await loadSessionView(supabase, session);
  if ("error" in result) return internalError(result.error.message);
  return NextResponse.json(result.view);
}
