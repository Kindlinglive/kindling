import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { validationFailed, notFound, internalError } from "@/lib/api/route-helpers";

const bodySchema = z.object({ passcode: z.string().min(4).max(40) });

/** Resolves a spoken/typed passcode to the full invite token. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_invite_token_by_prefix", {
    p_prefix: parsed.data.passcode,
  });

  if (error) return internalError(error.message);
  if (!data) return notFound("We couldn't find an invite for that code.");

  return NextResponse.json({ token: data });
}
