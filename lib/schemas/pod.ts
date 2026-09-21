import { z } from "zod";
import { podStructureSchema, isoTimestampSchema } from "./common";

export const podSchema = z.object({
  id: z.string().uuid(),
  structure: podStructureSchema,
  anniversaryDate: z.string().date().nullable(),
  createdAt: isoTimestampSchema,
  dissolvedAt: isoTimestampSchema.nullable(),
});
export type Pod = z.infer<typeof podSchema>;

export const podMemberSchema = z.object({
  userId: z.string().uuid(),
  displayName: z.string(),
  avatarUrl: z.string().url().nullable(),
  pronouns: z.string().nullable(),
  timezone: z.string(),
  localTime: z.string(), // computed server-side, e.g. "9:42 PM"
  joinedAt: isoTimestampSchema,
});
export type PodMember = z.infer<typeof podMemberSchema>;

export const podStreakSchema = z.object({
  podId: z.string().uuid(),
  currentStreak: z.number().int().min(0),
  graceDaysAvailable: z.number().int().min(0),
  lastIncrementedAt: z.string().date().nullable(),
});
export type PodStreak = z.infer<typeof podStreakSchema>;

export const dashboardResponseSchema = z.object({
  pod: podSchema,
  members: z.array(podMemberSchema).min(1),
  streak: podStreakSchema,
});
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;

export const createPodSchema = z.object({
  structure: podStructureSchema,
});
export type CreatePodInput = z.infer<typeof createPodSchema>;

export const createPodResponseSchema = z.object({
  pod: podSchema,
});

export const createInviteSchema = z.object({
  podId: z.string().uuid(),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const createInviteResponseSchema = z.object({
  token: z.string().uuid(),
  expiresAt: isoTimestampSchema,
  joinUrl: z.string(),
});

export const joinPodResponseSchema = z.object({
  pod: podSchema,
});

export const updatePodSchema = z.object({
  anniversaryDate: z.string().date().nullable().optional(),
});
export type UpdatePodInput = z.infer<typeof updatePodSchema>;

export const dissolvePodSchema = z.object({
  confirmationPhrase: z.string(),
});
export type DissolvePodInput = z.infer<typeof dissolvePodSchema>;
