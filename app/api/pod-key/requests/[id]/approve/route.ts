import { NextRequest, NextResponse } from "next/server";
import { requireUser, unauthenticated, validationFailed, pgErrorToResponse } from "@/lib/api/route-helpers";
import { approveKeyRequestSchema } from "@/lib/schemas/pod-key";

/** Store the Pod key, already sealed on the approver's device to the requesting device. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const parsed = approveKeyRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { error } = await supabase.rpc("approve_pod_key_request", {
    p_request_id: id,
    p_sealed_key: parsed.data.sealedKey,
  });
  if (error) return pgErrorToResponse(error);
  return NextResponse.json({ ok: true });
}
