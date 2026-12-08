"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiRequestError } from "@/lib/api-client";
import {
  dashboardResponseSchema,
  createPodResponseSchema,
  createInviteResponseSchema,
  joinPodResponseSchema,
  type CreatePodInput,
  type CreateInviteInput,
  type UpdatePodInput,
  type DissolvePodInput,
} from "@/lib/schemas/pod";
import { profileSchema, updateProfileSchema, type UpdateProfileInput } from "@/lib/schemas/profile";
import { z } from "zod";

/**
 * Pass `enabled: false` on pages that anonymous visitors can see (e.g.
 * /join/[token]): a 401 here trips the global "unauthenticated -> /sign-in"
 * handler in components/providers.tsx and bounces them off the page.
 */
export function useProfile({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ["profile"],
    queryFn: () => apiClient.get("/api/settings/profile", profileSchema.nullable()),
    enabled,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => {
      updateProfileSchema.parse(input);
      return apiClient.patch("/api/settings/profile", profileSchema, input);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
}

/** 404 (no Pod yet) resolves to `null` instead of throwing, so onboarding can branch on it. */
export function useDashboard(options?: { refetchInterval?: number | false }) {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      try {
        return await apiClient.get("/api/dashboard", dashboardResponseSchema);
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 404) return null;
        throw err;
      }
    },
    refetchInterval: options?.refetchInterval,
  });
}

export function useCreatePod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePodInput) =>
      apiClient.post("/api/onboarding/pod", createPodResponseSchema, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}

export function useCreateInvite() {
  return useMutation({
    mutationFn: (input: CreateInviteInput) =>
      apiClient.post("/api/onboarding/invite", createInviteResponseSchema, input),
  });
}

export function useAcceptInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      apiClient.post(`/api/onboarding/join/${token}`, joinPodResponseSchema),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}

export function useUpdatePod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdatePodInput) =>
      apiClient.patch("/api/settings/pod", createPodResponseSchema, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}

const okSchema = z.object({ ok: z.literal(true) });

export function useDissolvePod(podId: string) {
  return useMutation({
    mutationFn: (input: DissolvePodInput) =>
      apiClient.post(`/api/pods/${podId}/dissolve`, okSchema, input),
  });
}

export function useSetPodPublicKey(podId: string) {
  return useMutation({
    mutationFn: (publicKey: string) =>
      apiClient.post(`/api/pods/${podId}/key`, okSchema, { publicKey }),
  });
}
