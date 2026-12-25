import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
  internalError,
} from "@/lib/api/route-helpers";
import { loadSessionView } from "@/lib/api/explore";
import { submitContributionSchema } from "@/lib/schemas/explore";

/**
 * Submit this member's one contribution (already encrypted client-side).
 * The RPC enforces "today only", one per member, debate turn order, and
 * records the member's streak key.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const parsed = submitContributionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data: session, error } = await supabase.rpc("submit_expedition_contribution", {
    p_session_id: id,
    p_contribution_id: parsed.data.id,
    // A "confirm" (skill challenge) carries no content; the RPC nulls it.
    p_ciphertext: parsed.data.ciphertext ?? "",
  });
  if (error) return pgErrorToResponse(error);
  if (!session) return internalError("No session returned.");

  const result = await loadSessionView(supabase, session);
  if ("error" in result) return internalError(result.error.message);
  return NextResponse.json(result.view);
}
