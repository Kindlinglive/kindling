import { NextRequest, NextResponse } from "next/server";
import { requireUser, unauthenticated, notFound, internalError, validationFailed } from "@/lib/api/route-helpers";
import { loadSessionView } from "@/lib/api/explore";
import { z } from "zod";

/** One session, e.g. behind a chat activity card. RLS limits it to the caller's Pod. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return validationFailed("Invalid session id.");
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data: session, error } = await supabase
    .from("pod_expedition_sessions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) return internalError(error.message);
  if (!session) return notFound("That Expedition isn't in your Pod.");

  const result = await loadSessionView(supabase, session);
  if ("error" in result) return internalError(result.error.message);
  return NextResponse.json(result.view);
}
