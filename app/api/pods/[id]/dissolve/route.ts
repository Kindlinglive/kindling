import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
  internalError,
  forbidden,
} from "@/lib/api/route-helpers";
import { dissolvePodSchema } from "@/lib/schemas/pod";

/**
 * Pods have no user-facing "name" field in this data model, so the
 * confirmation phrase is fixed rather than "type the Pod's name" -- see
 * /docs/decisions.md.
 */
export const DISSOLVE_CONFIRMATION_PHRASE = "DISSOLVE OUR POD";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = dissolvePodSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  if (parsed.data.confirmationPhrase !== DISSOLVE_CONFIRMATION_PHRASE) {
    return validationFailed(`You must type "${DISSOLVE_CONFIRMATION_PHRASE}" exactly to confirm.`);
  }

  // Refuse non-members before touching Storage at all.
  const { data: isMember, error: memberError } = await supabase.rpc("is_pod_member", { p_pod_id: id });
  if (memberError) return pgErrorToResponse(memberError);
  if (isMember !== true) return forbidden();

  // Empty the Pod's encrypted media first: once the membership rows are
  // gone, the Storage delete policy (is_pod_member) would no longer allow it.
  const media = await deletePodMedia(supabase, id);
  if (media.error) return internalError(`Couldn't delete your Pod's media: ${media.error}`);

  const { error } = await supabase.rpc("dissolve_pod", { p_pod_id: id });
  if (error) return pgErrorToResponse(error);

  return NextResponse.json({ ok: true });
}

type ServerClient = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Removes every object under pod-media/{podId}/ (voice notes live in voice/). */
async function deletePodMedia(supabase: ServerClient, podId: string): Promise<{ error: string | null }> {
  const bucket = supabase.storage.from("pod-media");
  for (const folder of [`${podId}/voice`, podId]) {
    for (;;) {
      const { data, error } = await bucket.list(folder, { limit: 1000 });
      if (error) return { error: error.message };
      const files = (data ?? []).filter((f) => f.id !== null); // skip sub-folder placeholders
      if (!files.length) break;
      const { error: rmError } = await bucket.remove(files.map((f) => `${folder}/${f.name}`));
      if (rmError) return { error: rmError.message };
      if (files.length < 1000) break;
    }
  }
  return { error: null };
}
