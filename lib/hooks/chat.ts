"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { encryptBlob, encryptJson, type CipherPurpose } from "@/lib/e2ee";
import {
  CHAT_LIMITS,
  chatListResponseSchema,
  chatMessageSchema,
  type ChatMessage,
  type Doodle,
  type VoiceMeta,
} from "@/lib/schemas/chat";
import { z } from "zod";

export const CHAT_KEY = ["chat", "messages"] as const;

type ChatPage = z.infer<typeof chatListResponseSchema>;

/**
 * Latest page of messages. Supabase Realtime pushes new rows (RLS applies
 * to postgres_changes, so a member only hears their own Pod); polling every
 * 15s backs it up when the socket is down or blocked.
 */
export function useChatMessages(podId: string) {
  const qc = useQueryClient();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`pod-chat:${podId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: `pod_id=eq.${podId}` },
        () => {
          void qc.invalidateQueries({ queryKey: CHAT_KEY });
          void qc.invalidateQueries({ queryKey: ["dashboard"] });
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [podId, qc]);

  return useQuery({
    queryKey: CHAT_KEY,
    queryFn: () => apiClient.get("/api/chat/messages", chatListResponseSchema),
    refetchInterval: 15_000,
  });
}

export async function fetchOlderMessages(before: string): Promise<ChatPage> {
  return apiClient.get(`/api/chat/messages?before=${encodeURIComponent(before)}`, chatListResponseSchema);
}

export type OutgoingMessage =
  | { kind: "text"; text: string }
  | { kind: "doodle"; doodle: Doodle }
  | { kind: "voice"; audio: Blob; meta: VoiceMeta };

export class ChatSendError extends Error {}

export function useSendChatMessage(podId: string, privateKey: string) {
  const qc = useQueryClient();
  const ctx = (purpose: CipherPurpose, itemId: string) => ({ podId, privateKey, purpose, itemId });

  return useMutation({
    mutationFn: async (msg: OutgoingMessage): Promise<ChatMessage> => {
      const id = crypto.randomUUID();

      if (msg.kind === "text") {
        const ciphertext = await encryptJson(ctx("chat:text", id), { text: msg.text });
        return apiClient.post("/api/chat/messages", chatMessageSchema, { id, kind: "text", ciphertext });
      }

      if (msg.kind === "doodle") {
        const ciphertext = await encryptJson(ctx("chat:doodle", id), msg.doodle);
        if (ciphertext.length > CHAT_LIMITS.doodleMaxCiphertext) {
          throw new ChatSendError("That doodle is too detailed to send. Try fewer strokes.");
        }
        return apiClient.post("/api/chat/messages", chatMessageSchema, { id, kind: "doodle", ciphertext });
      }

      // Voice: encrypt the audio, upload the ciphertext, then send the
      // (encrypted) metadata row that points at it.
      const sealed = await encryptBlob(ctx("chat:voice-blob", id), new Uint8Array(await msg.audio.arrayBuffer()));
      if (sealed.length > CHAT_LIMITS.voiceMaxBytes) {
        throw new ChatSendError("That voice note is too long to send.");
      }
      const path = `${podId}/voice/${id}.bin`;
      const supabase = createClient();
      const upload = await supabase.storage
        .from("pod-media")
        .upload(path, new Blob([sealed as BlobPart], { type: "application/octet-stream" }), {
          contentType: "application/octet-stream",
          upsert: false,
        });
      if (upload.error) {
        throw new ChatSendError(
          /row-level security|policy/i.test(upload.error.message)
            ? "Your Pod has hit its voice note limit for now. Try again later."
            : "Couldn't upload that voice note."
        );
      }
      try {
        const ciphertext = await encryptJson(ctx("chat:voice-meta", id), msg.meta);
        return await apiClient.post("/api/chat/messages", chatMessageSchema, {
          id,
          kind: "voice",
          ciphertext,
          mediaPath: path,
        });
      } catch (err) {
        await supabase.storage.from("pod-media").remove([path]);
        throw err;
      }
    },
    onSuccess: (sent) => {
      qc.setQueryData<ChatPage>(CHAT_KEY, (old) =>
        old && !old.messages.some((m) => m.id === sent.id)
          ? { ...old, messages: [...old.messages, sent] }
          : old
      );
    },
  });
}

/** Marks Chat read whenever the newest visible message changes. */
export function useMarkChatRead(latestId: string | undefined) {
  const qc = useQueryClient();
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!latestId || last.current === latestId) return;
    last.current = latestId;
    void fetch("/api/chat/read", { method: "POST" }).then(() =>
      qc.invalidateQueries({ queryKey: ["dashboard"] })
    );
  }, [latestId, qc]);
}

/** Downloads a voice note's ciphertext with the member's own session (no signed URL). */
export async function downloadVoiceBlob(path: string): Promise<Uint8Array> {
  const { data, error } = await createClient().storage.from("pod-media").download(path);
  if (error || !data) throw new Error("Couldn't load that voice note.");
  return new Uint8Array(await data.arrayBuffer());
}
