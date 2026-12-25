import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
  internalError,
} from "@/lib/api/route-helpers";
import { createKeyRequestSchema, keyRequestSchema } from "@/lib/schemas/pod-key";
import type { Database } from "@/lib/supabase/database.types";

type Row = Database["public"]["Tables"]["pod_key_requests"]["Row"];

const toRequest = (r: Row) =>
  keyRequestSchema.parse({
    id: r.id,
    requesterId: r.requester_id,
    devicePublicKey: r.device_public_key,
    sealedKey: r.sealed_key,
    createdAt: r.created_at,
  });

/** The caller's Pod's open key requests (last 24h; RLS-scoped). */
export async function GET() {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const [{ data, error }, { data: canReset, error: resetError }] = await Promise.all([
    supabase.from("pod_key_requests").select("*").order("created_at", { ascending: false }).limit(20),
    supabase.rpc("can_reset_pod_key"),
  ]);
  if (error) return internalError(error.message);
  if (resetError) return pgErrorToResponse(resetError);

  return NextResponse.json({ requests: data.map(toRequest), canReset: canReset === true });
}

/** A device without the Pod key asks for it, sending only a throwaway public key. */
export async function POST(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const parsed = createKeyRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data, error } = await supabase.rpc("request_pod_key", {
    p_device_public_key: parsed.data.devicePublicKey,
  });
  if (error) return pgErrorToResponse(error);
  if (!data) return internalError("No request returned.");
  return NextResponse.json(toRequest(data));
}
