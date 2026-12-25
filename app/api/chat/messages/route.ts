import { NextRequest, NextResponse } from "next/server";
import {
  requireUser,
  unauthenticated,
  validationFailed,
  pgErrorToResponse,
  internalError,
  notFound,
} from "@/lib/api/route-helpers";
import { chatMessageSchema, sendChatMessageSchema, type ChatMessage } from "@/lib/schemas/chat";
import type { Database } from "@/lib/supabase/database.types";

const PAGE = 50;

function toMessage(row: Database["public"]["Tables"]["chat_messages"]["Row"]): ChatMessage {
  return chatMessageSchema.parse({
    id: row.id,
    senderId: row.sender_id,
    kind: row.kind,
    ciphertext: row.ciphertext,
    mediaPath: row.media_path,
    mediaBytes: row.media_bytes,
    sessionId: row.session_id,
    createdAt: row.created_at,
  });
}

/** Latest page of the caller's Pod chat (?before=<iso> for older). Ciphertext only. */
export async function GET(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const { data: membership } = await supabase
    .from("pod_members")
    .select("pod_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) return notFound("You don't have a Pod yet.");

  let query = supabase
    .from("chat_messages")
    .select("*")
    .eq("pod_id", membership.pod_id)
    .order("created_at", { ascending: false })
    .limit(PAGE + 1);
  const before = request.nextUrl.searchParams.get("before");
  if (before) {
    if (Number.isNaN(Date.parse(before))) return validationFailed("Invalid 'before'.");
    query = query.lt("created_at", before);
  }

  const { data, error } = await query;
  if (error) return internalError(error.message);

  const page = data.slice(0, PAGE).reverse();
  return NextResponse.json({ messages: page.map(toMessage), hasMore: data.length > PAGE });
}

/** Send an already-encrypted message. Voice blobs are uploaded to Storage first. */
export async function POST(request: NextRequest) {
  const { user, supabase } = await requireUser();
  if (!user) return unauthenticated();

  const parsed = sendChatMessageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationFailed(parsed.error.message);

  const { data, error } = await supabase.rpc("send_chat_message", {
    p_id: parsed.data.id,
    p_kind: parsed.data.kind,
    p_ciphertext: parsed.data.ciphertext,
    p_media_path: parsed.data.mediaPath,
  });
  if (error) return pgErrorToResponse(error);
  if (!data) return internalError("No message returned.");

  return NextResponse.json(toMessage(data));
}
