import { NextRequest, NextResponse } from "next/server";
import { requireUser, unauthenticated, validationFailed, pgErrorToResponse } from "@/lib/api/route-helpers";
import { z } from "zod";

const bodySchema = z.object({ publicKey: z.string().min(1) });

/** Stores the PUBLIC half of a Pod's E2EE keypair. See lib/crypto.ts. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { error } = await supabase.rpc("set_pod_public_key", {
    p_pod_id: id,
    p_public_key: parsed.data.publicKey,
  });
  if (error) return pgErrorToResponse(error);

  return NextResponse.json({ ok: true });
}
