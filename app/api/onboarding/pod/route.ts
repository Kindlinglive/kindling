import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
} from "@/lib/api/route-helpers";
import { createPodSchema } from "@/lib/schemas/pod";

export async function POST(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const body = await request.json().catch(() => null);
  const parsed = createPodSchema.safeParse(body);
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data, error } = await supabase.rpc("create_pod", {
    // p_anniversary_date defaults to null in SQL; it's set in onboarding step 4.
    p_structure: parsed.data.structure,
  });

  if (error) return pgErrorToResponse(error);

  return NextResponse.json({
    pod: {
      id: data.id,
      structure: data.structure,
      anniversaryDate: data.anniversary_date,
      createdAt: data.created_at,
      dissolvedAt: data.dissolved_at,
    },
  });
}
