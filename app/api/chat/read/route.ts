import { NextResponse } from "next/server";
import { requireUser, unauthenticated, pgErrorToResponse } from "@/lib/api/route-helpers";

/** Marks the caller's Pod chat as read up to now. */
export async function POST() {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();
  const { error } = await supabase.rpc("mark_chat_read");
  if (error) return pgErrorToResponse(error);
  return NextResponse.json({ ok: true });
}
