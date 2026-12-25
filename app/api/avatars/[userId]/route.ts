import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, unauthenticated, notFound } from "@/lib/api/route-helpers";

/**
 * Serves an avatar to the owner or a Pod-mate, using the viewer's own session:
 * profiles RLS decides whose profile is visible, and the storage policy
 * "pod-mates can view avatars" (migration 0011) decides who can read the file.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!z.string().uuid().safeParse(userId).success) return notFound("No such avatar.");

  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data: profile } = await supabase
    .from("profiles")
    .select("avatar_url")
    .eq("id", userId)
    .maybeSingle();
  const path = profile?.avatar_url;
  if (!path || !path.startsWith(`${userId}/`)) return notFound("No such avatar.");

  const { data: blob, error } = await supabase.storage.from("avatars").download(path);
  if (error || !blob) return notFound("No such avatar.");

  return new NextResponse(blob, {
    headers: {
      "Content-Type": blob.type || "application/octet-stream",
      // Private: never stored by shared caches. The URL carries the path as a
      // version, so a new upload gets a new URL.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
