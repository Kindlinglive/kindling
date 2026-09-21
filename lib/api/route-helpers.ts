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

/** Maps a Postgres error raised by our SECURITY DEFINER functions to an HTTP status. */
export function pgErrorToResponse(error: { code?: string; message: string }) {
  const message = error.message ?? "";
  if (message.includes("forbidden")) return forbidden();
  if (message.includes("not_found")) return notFound();
  if (
    message.includes("invite_expired") ||
    message.includes("invite_already_used") ||
    message.includes("already_member") ||
    message.includes("pod_full") ||
    message.includes("invalid_structure")
  ) {
    return jsonError(ERROR_CODES.CONFLICT, message, 409);
  }
  if (message.includes("unauthenticated")) return unauthenticated();
  return internalError(message);
}
