import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

/**
 * Exchanges a Supabase auth `code` for a session cookie, then redirects to
 * `next`. Every auth link lands here: OAuth (Google/Apple), sign-up
 * confirmation emails, and password-reset emails. `next` defaults to
 * /dashboard; a new OAuth user with no Pod is bounced from there to
 * /onboarding, where a missing profile row sends them to step 1.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/dashboard");

  if (!code) {
    return NextResponse.redirect(new URL("/sign-in?error=missing_code", request.url));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/sign-in?error=auth_callback", request.url));
  }

  return NextResponse.redirect(new URL(next, request.url));
}
