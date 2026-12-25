import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  internalError,
} from "@/lib/api/route-helpers";
import { updateProfileSchema, type Profile } from "@/lib/schemas/profile";
import { themePreferenceSchema } from "@/lib/schemas/common";
import { avatarSrc } from "@/lib/avatars";
import type { Database } from "@/lib/supabase/database.types";

type ProfileUpsert = Database["public"]["Tables"]["profiles"]["Insert"];

function toProfile(row: {
  id: string;
  display_name: string;
  avatar_url: string | null;
  pronouns: string | null;
  timezone: string;
  theme_preference: string; // text + CHECK constraint; validated below
  created_at: string;
}): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: avatarSrc(row.id, row.avatar_url),
    pronouns: row.pronouns,
    timezone: row.timezone,
    themePreference: themePreferenceSchema.parse(row.theme_preference),
    createdAt: row.created_at,
  };
}

export async function GET() {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) return internalError(error.message);
  if (!data) return NextResponse.json(null);

  return NextResponse.json(toProfile(data));
}

/**
 * Upsert semantics: onboarding step 1 (profile doesn't exist yet) and later
 * profile edits both go through this same route. See /docs/decisions.md for
 * why this wasn't split into a separate onboarding endpoint.
 */
export async function PATCH(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data: existing } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!existing && !parsed.data.displayName) {
    return validationFailed("displayName is required to create a profile.");
  }

  const patch: ProfileUpsert = {
    id: user.id,
    display_name: parsed.data.displayName ?? existing!.display_name,
  };
  if (parsed.data.avatarPath !== undefined) {
    // Only your own folder: the storage policy already limits uploads to it.
    if (parsed.data.avatarPath && !parsed.data.avatarPath.startsWith(`${user.id}/`)) {
      return validationFailed("avatarPath must be in your own folder.");
    }
    patch.avatar_url = parsed.data.avatarPath;
  }
  if (parsed.data.pronouns !== undefined) patch.pronouns = parsed.data.pronouns;
  if (parsed.data.timezone !== undefined) patch.timezone = parsed.data.timezone;
  if (parsed.data.themePreference !== undefined) patch.theme_preference = parsed.data.themePreference;

  const { data, error } = await supabase
    .from("profiles")
    .upsert(patch, { onConflict: "id" })
    .select("*")
    .single();

  if (error) return internalError(error.message);

  return NextResponse.json(toProfile(data));
}
