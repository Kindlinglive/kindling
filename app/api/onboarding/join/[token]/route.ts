import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  requireUser,
  unauthenticated,
  notFound,
  internalError,
  pgErrorToResponse,
} from "@/lib/api/route-helpers";

/** Preview an invite before accepting it -- works for signed-out visitors too. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_invite_preview", { p_token: token }).maybeSingle();

  if (error) return internalError(error.message);
  if (!data) return notFound("This invite link is invalid.");

  return NextResponse.json({
    podStructure: data.pod_structure,
    inviterDisplayName: data.inviter_display_name,
    expiresAt: data.expires_at,
    isExpired: data.is_expired,
    isAccepted: data.is_accepted,
  });
}

export async function POST(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data, error } = await supabase.rpc("accept_pod_invite", { p_token: token });
  if (error) return pgErrorToResponse(error);

  return NextResponse.json({
    pod: {
      id: data.id,
      structure: data.structure,
      anniversaryDate: data.anniversary_date,
      createdAt: data.created_at,
      dissolvedAt: data.dissolved_at,
    },
  });
}
