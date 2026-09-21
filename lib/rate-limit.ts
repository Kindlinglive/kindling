import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Checks and increments a request-scoped rate-limit counter enforced in
 * Postgres (see migration 0002). Keys on both the account identifier and
 * the client IP so one doesn't let the other bypass the cap.
 */
export async function checkRateLimit(
  supabase: SupabaseClient,
  action: string,
  identifiers: string[],
  { maxAttempts = 8, windowSeconds = 15 * 60 } = {}
): Promise<boolean> {
  for (const id of identifiers) {
    const { data, error } = await supabase.rpc("check_and_increment_rate_limit", {
      p_key: `${action}:${id}`,
      p_max_attempts: maxAttempts,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      // Fail open on infra error rather than locking everyone out, but log it.
      console.error("[rate-limit] check failed:", error.message);
      continue;
    }
    if (data === false) return false;
  }
  return true;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "unknown";
}
