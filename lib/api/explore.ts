import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import {
  contributionKindSchema,
  expeditionSchema,
  sessionStateSchema,
  type SessionView,
} from "@/lib/schemas/explore";

type Db = SupabaseClient<Database>;
type SessionRow = Database["public"]["Tables"]["pod_expedition_sessions"]["Row"];

export function toExpedition(row: Database["public"]["Tables"]["micro_expeditions"]["Row"]) {
  return expeditionSchema.parse({
    id: row.id,
    pillar: row.pillar,
    type: row.type,
    title: row.title,
    summary: row.summary,
    content: row.content,
  });
}

/**
 * Everything a member's screen needs for one session. Runs with the
 * member's own session, so RLS decides which contributions come back.
 */
export async function loadSessionView(
  supabase: Db,
  session: SessionRow
): Promise<{ view: SessionView } | { error: { message: string } }> {
  const [exp, contribs, meta] = await Promise.all([
    supabase.from("micro_expeditions").select("*").eq("id", session.expedition_id).single(),
    supabase
      .from("pod_expedition_contributions")
      .select("id, user_id, kind, seq, ciphertext, created_at")
      .eq("session_id", session.id)
      .order("seq"),
    supabase.rpc("expedition_session_meta", { p_session_id: session.id }),
  ]);
  if (exp.error || !exp.data) return { error: { message: exp.error?.message ?? "Expedition not found." } };
  if (contribs.error) return { error: contribs.error };
  if (meta.error) return { error: meta.error };
  const m = meta.data?.[0];

  return {
    view: {
      session: {
        id: session.id,
        assignedFor: session.assigned_for,
        state: sessionStateSchema.parse(session.state),
        leadUserId: session.lead_user_id,
        revealMode: session.reveal_mode === "live" ? "live" : "on_complete",
        completedAt: session.completed_at,
      },
      expedition: toExpedition(exp.data),
      turnOrder: m?.turn_order ?? [],
      contributedUserIds: m?.contributed ?? [],
      contributions: (contribs.data ?? []).map((c) => ({
        id: c.id,
        userId: c.user_id,
        kind: contributionKindSchema.parse(c.kind),
        seq: c.seq,
        ciphertext: c.ciphertext,
        createdAt: c.created_at,
      })),
    },
  };
}
