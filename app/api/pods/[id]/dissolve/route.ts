import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
} from "@/lib/api/route-helpers";
import { dissolvePodSchema } from "@/lib/schemas/pod";

/**
 * Pods have no user-facing "name" field in this data model, so the
 * confirmation phrase is fixed rather than "type the Pod's name" -- see
 * /docs/decisions.md.
 */
export const DISSOLVE_CONFIRMATION_PHRASE = "DISSOLVE OUR POD";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = dissolvePodSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  if (parsed.data.confirmationPhrase !== DISSOLVE_CONFIRMATION_PHRASE) {
    return validationFailed(`You must type "${DISSOLVE_CONFIRMATION_PHRASE}" exactly to confirm.`);
  }

  const { error } = await supabase.rpc("dissolve_pod", { p_pod_id: id });
  if (error) return pgErrorToResponse(error);

  return NextResponse.json({ ok: true });
}
