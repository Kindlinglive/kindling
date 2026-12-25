import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
  internalError,
} from "@/lib/api/route-helpers";
import { loadSessionView } from "@/lib/api/explore";
import { swapExpeditionSchema } from "@/lib/schemas/explore";

/** Swap today's Expedition for one from the library (only before anyone has contributed). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const parsed = swapExpeditionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data: session, error } = await supabase.rpc("swap_today_expedition", {
    p_session_id: id,
    p_expedition_id: parsed.data.expeditionId,
  });
  if (error) return pgErrorToResponse(error);
  if (!session) return internalError("No session returned.");

  const result = await loadSessionView(supabase, session);
  if ("error" in result) return internalError(result.error.message);
  return NextResponse.json(result.view);
}
