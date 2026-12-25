import { NextRequest, NextResponse } from "next/server";
import { requireUser, unauthenticated, validationFailed, pgErrorToResponse } from "@/lib/api/route-helpers";
import { resetPodKeySchema } from "@/lib/schemas/pod-key";

/** Start over with a new Pod key. Refused (409 key_in_use) once anything is encrypted. */
export async function POST(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const parsed = resetPodKeySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { error } = await supabase.rpc("reset_pod_key", { p_public_key: parsed.data.publicKey });
  if (error) return pgErrorToResponse(error);
  return NextResponse.json({ ok: true });
}
