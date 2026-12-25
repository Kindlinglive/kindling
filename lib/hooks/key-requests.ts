"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { keyRequestSchema, keyRequestsResponseSchema, type KeyRequest } from "@/lib/schemas/pod-key";
import { openSealedPodKey, sealPodKeyForDevice } from "@/lib/e2ee";
import { generatePodKeypair, storeLocalPodPrivateKey } from "@/lib/crypto";
import {
  forgetDeviceKeypair,
  getOrCreateDeviceKeypair,
  notifyPodKeyChanged,
  peekDeviceKeypair,
  storeVerifiedPodKey,
} from "@/lib/pod-key";
import { z } from "zod";

const KEY = ["pod-key", "requests"] as const;
const ok = z.object({ ok: z.literal(true) });

export function useKeyRequests({ enabled = true, intervalMs = 10_000 } = {}) {
  return useQuery({
    queryKey: KEY,
    queryFn: () => apiClient.get("/api/pod-key/requests", keyRequestsResponseSchema),
    enabled,
    refetchInterval: intervalMs,
  });
}

/** Requesting side: ask for the key, then pick it up as soon as someone approves. */
export function useRequestPodKey(podId: string, podPublicKey: string) {
  const qc = useQueryClient();
  const requests = useKeyRequests({ intervalMs: 4_000 });
  const device = typeof window === "undefined" ? null : peekDeviceKeypair(podId);
  const mine: KeyRequest | undefined = device
    ? requests.data?.requests.find((r) => r.devicePublicKey === device.publicKey)
    : undefined;
  const opening = useRef(false);

  const ask = useMutation({
    mutationFn: async () => {
      const pair = await getOrCreateDeviceKeypair(podId);
      return apiClient.post("/api/pod-key/requests", keyRequestSchema, { devicePublicKey: pair.publicKey });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });

  // Approved: open the sealed key, verify it against the Pod, store it.
  useEffect(() => {
    if (!mine?.sealedKey || !device || opening.current) return;
    opening.current = true;
    (async () => {
      try {
        const podKey = await openSealedPodKey(mine.sealedKey!, device);
        await storeVerifiedPodKey(podId, podPublicKey, podKey);
        forgetDeviceKeypair(podId);
        await apiClient.delete(`/api/pod-key/requests/${mine.id}`, ok).catch(() => undefined);
      } finally {
        opening.current = false;
      }
    })();
  }, [mine?.sealedKey, mine?.id, device, podId, podPublicKey]);

  return { request: mine, ask, canReset: requests.data?.canReset ?? false, devicePublicKey: device?.publicKey };
}

/** Approving side: seal this device's Pod key to the requesting device. */
export function useApproveKeyRequest(podPrivateKey: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (req: KeyRequest) => {
      const sealedKey = await sealPodKeyForDevice(podPrivateKey, req.devicePublicKey);
      return apiClient.post(`/api/pod-key/requests/${req.id}/approve`, ok, { sealedKey });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeclineKeyRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/pod-key/requests/${id}`, ok),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Nobody has the key and nothing is encrypted yet: switch the Pod to a new key from this device. */
export function useResetPodKey(podId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const pair = await generatePodKeypair();
      await apiClient.post("/api/pod-key/reset", ok, { publicKey: pair.publicKey });
      storeLocalPodPrivateKey(podId, pair.privateKey);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      await qc.invalidateQueries({ queryKey: KEY });
      notifyPodKeyChanged();
    },
  });
}
