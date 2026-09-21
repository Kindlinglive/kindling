import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validationFailed, jsonError } from "@/lib/api/route-helpers";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { signInSchema } from "@/lib/schemas/auth";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const supabase = await createClient();
  const ip = clientIp(request);

  const allowed = await checkRateLimit(supabase, "sign-in", [parsed.data.email, ip], {
    maxAttempts: 8,
    windowSeconds: 15 * 60,
  });
  if (!allowed) {
    return jsonError("rate_limited", "Too many sign-in attempts. Try again in a few minutes.", 429);
  }

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return jsonError("invalid_credentials", "Incorrect email or password.", 401);

  return NextResponse.json({ ok: true });
}
