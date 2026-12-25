import { NextResponse } from "next/server";
import { requireUser, unauthenticated, internalError } from "@/lib/api/route-helpers";
import { toExpedition } from "@/lib/api/explore";

/** The active Micro-Expedition library (shared content, not Pod data). */
export async function GET() {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data, error } = await supabase
    .from("micro_expeditions")
    .select("*")
    .eq("active", true)
    .order("pillar")
    .order("title");
  if (error) return internalError(error.message);

  return NextResponse.json({ expeditions: data.map(toExpedition) });
}
