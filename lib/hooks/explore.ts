"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiRequestError } from "@/lib/api-client";
import { libraryResponseSchema, sessionViewSchema, type Contribution, type SessionView } from "@/lib/schemas/explore";
import { decryptJson, encryptJson } from "@/lib/e2ee";

export const TODAY_KEY = ["explore", "today"] as const;

/**
 * Today's session. Polls every 5s while it's under way so the other
 * members' progress (and the reveal) arrives without a refresh. A Pod that
 * still has one member resolves to "incomplete" instead of throwing.
 */
export function useTodaySession() {
  return useQuery({
    queryKey: TODAY_KEY,
    queryFn: async (): Promise<SessionView | "incomplete"> => {
      try {
        return await apiClient.get("/api/explore/today", sessionViewSchema);
      } catch (err) {
        if (err instanceof ApiRequestError && err.code === "pod_incomplete") return "incomplete";
        throw err;
      }
    },
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d || d === "incomplete") return 15_000;
      // Snappy while someone is mid-game, so the reveal lands within seconds.
      return d.session.state === "completed" ? false : 5_000;
    },
  });
}

export function useSessionView(sessionId: string | null) {
  return useQuery({
    queryKey: ["explore", "session", sessionId],
    queryFn: () => apiClient.get(`/api/explore/sessions/${sessionId}`, sessionViewSchema),
    enabled: !!sessionId,
    staleTime: 60_000,
  });
}

export function useLibrary() {
  return useQuery({
    queryKey: ["explore", "library"],
    queryFn: () => apiClient.get("/api/explore/library", libraryResponseSchema),
    staleTime: 10 * 60_000,
  });
}

export function useSubmitContribution(podId: string, privateKey: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sessionId, payload }: { sessionId: string; payload: unknown | null }) => {
      const id = crypto.randomUUID();
      const ciphertext =
        payload === null
          ? null
          : await encryptJson({ podId, privateKey, purpose: "expedition:contribution", itemId: id }, payload);
      return apiClient.post(`/api/explore/sessions/${sessionId}/contributions`, sessionViewSchema, {
        id,
        ciphertext,
      });
    },
    onSuccess: (view) => {
      qc.setQueryData(TODAY_KEY, view);
      // The streak key and the chat activity card may both have changed.
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["chat"] });
    },
  });
}

export function useSwapExpedition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, expeditionId }: { sessionId: string; expeditionId: string }) =>
      apiClient.post(`/api/explore/sessions/${sessionId}/swap`, sessionViewSchema, { expeditionId }),
    onSuccess: (view) => qc.setQueryData(TODAY_KEY, view),
  });
}

/** Decrypts every visible contribution; undecryptable ones map to null. */
export function useDecryptedContributions(
  podId: string,
  privateKey: string,
  contributions: Contribution[]
): Map<string, unknown> | null {
  const [out, setOut] = useState<Map<string, unknown> | null>(null);
  const signature = contributions.map((c) => c.id).join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const map = new Map<string, unknown>();
      for (const c of contributions) {
        if (!c.ciphertext) {
          map.set(c.id, null);
          continue;
        }
        try {
          map.set(
            c.id,
            await decryptJson({ podId, privateKey, purpose: "expedition:contribution", itemId: c.id }, c.ciphertext)
          );
        } catch {
          map.set(c.id, null);
        }
      }
      if (!cancelled) setOut(map);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podId, privateKey, signature]);

  return out;
}
