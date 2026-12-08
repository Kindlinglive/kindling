import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validationFailed, jsonError } from "@/lib/api/route-helpers";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { forgotPasswordSchema } from "@/lib/schemas/auth";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const supabase = await createClient();
  const ip = clientIp(request);

  const allowed = await checkRateLimit(supabase, "forgot-password", [parsed.data.email, ip], {
    maxAttempts: 5,
    windowSeconds: 60 * 60,
  });
  if (!allowed) {
    return jsonError("rate_limited", "Too many reset requests. Try again later.", 429);
  }

  // Always report success even if the email doesn't exist, to avoid leaking
  // account existence.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    // Via /auth/callback so the reset code is exchanged for a session before
    // /reset-password calls updateUser(); landing there directly has no session.
    redirectTo: `${request.nextUrl.origin}/auth/callback?next=/reset-password`,
  });

  return NextResponse.json({ ok: true });
}
