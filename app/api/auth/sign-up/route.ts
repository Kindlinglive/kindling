import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validationFailed, jsonError, internalError } from "@/lib/api/route-helpers";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { signUpSchema } from "@/lib/schemas/auth";
import { safeNextPath } from "@/lib/safe-next";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const supabase = await createClient();
  const ip = clientIp(request);

  const allowed = await checkRateLimit(supabase, "sign-up", [ip], {
    maxAttempts: 10,
    windowSeconds: 60 * 60,
  });
  if (!allowed) {
    return jsonError("rate_limited", "Too many sign-up attempts. Try again later.", 429);
  }

  // With email confirmations on (hosted staging/production), the emailed link
  // must land on /auth/callback, the only place the code is exchanged for a
  // session. Without this it lands on the Site URL signed out.
  const next = safeNextPath(parsed.data.next, "/onboarding");
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${request.nextUrl.origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return internalError(error.message);

  // When email confirmations are disabled (e.g. local dev / Playwright),
  // Supabase returns a session immediately and the cookie is already set.
  return NextResponse.json({ ok: true, sessionCreated: !!data.session });
}
