import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiError, ERROR_CODES } from "@/lib/schemas/common";

export function jsonError(code: string, message: string, status: number) {
  return NextResponse.json(apiError(code, message), { status });
}

export const unauthenticated = () =>
  jsonError(ERROR_CODES.UNAUTHENTICATED, "You must be signed in.", 401);

export const notFound = (message = "Not found.") =>
  jsonError(ERROR_CODES.NOT_FOUND, message, 404);

export const forbidden = (message = "You don't have access to this resource.") =>
  jsonError(ERROR_CODES.FORBIDDEN, message, 403);

export const validationFailed = (message: string) =>
  jsonError(ERROR_CODES.VALIDATION_FAILED, message, 400);

export const internalError = (message = "Something went wrong.") =>
  jsonError(ERROR_CODES.INTERNAL, message, 500);

/**
 * Resolves the authenticated user for a Route Handler using the request's
 * own session (never the service role key). Every Pod-scoped route calls
 * this first and returns 401 immediately if it fails.
 */
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return { user: null, supabase } as const;
  return { user, supabase } as const;
}

/** State conflicts: the request was fine, but the Pod/session is not in a state that allows it. */
const CONFLICT_ERRORS = [
  "invite_expired",
  "invite_already_used",
  "already_member",
  "pod_full",
  "invalid_structure",
  "key_already_set",
  "pod_incomplete",
  "session_completed",
  "session_not_today",
  "session_started",
  "already_contributed",
  "not_your_turn",
  "media_missing",
  "key_in_use",
] as const;

/** Bad input that got past Zod (checked again in SQL). */
const INVALID_ERRORS = ["content_required", "invalid_kind", "invalid_media_path", "invalid_public_key", "invalid_sealed_key", "media_too_large"] as const;

/**
 * Maps a Postgres error raised by our SECURITY DEFINER functions to an HTTP
 * status. The SQL exception name becomes the API error code, so the client
 * can branch on e.g. "not_your_turn" without parsing messages.
 */
export function pgErrorToResponse(error: { code?: string; message: string }) {
  const message = error.message ?? "";
  if (message.includes("forbidden")) return forbidden();
  if (message.includes("not_found")) return notFound();
  const conflict = CONFLICT_ERRORS.find((c) => message.includes(c));
  if (conflict) return jsonError(conflict, message, 409);
  const invalid = INVALID_ERRORS.find((c) => message.includes(c));
  if (invalid) return jsonError(invalid, message, 400);
  if (message.includes("rate_limited")) return jsonError("rate_limited", "Slow down a little and try again.", 429);
  // Storage RLS rejections (quota or hourly voice limit) surface as a policy violation.
  if (message.includes("row-level security")) {
    return jsonError("media_limit", "Your Pod has hit its voice note limit for now.", 429);
  }
  if (message.includes("unauthenticated")) return unauthenticated();
  return internalError(message);
}
