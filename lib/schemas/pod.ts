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
  avatarUrl: z.string().nullable(), // same-origin /api/avatars/{user}
  pronouns: z.string().nullable(),
  timezone: z.string(),
  localTime: z.string(), // computed server-side, e.g. "9:42 PM"
  joinedAt: isoTimestampSchema,
});
export type PodMember = z.infer<typeof podMemberSchema>;

export const podStreakSchema = z.object({
  podId: z.string().uuid(),
  currentStreak: z.number().int().min(0),
  longestStreak: z.number().int().min(0),
  graceDaysAvailable: z.number().int().min(0),
  /** The missed day a Flame Shield covered most recently, if any. */
  graceUsedOn: z.string().date().nullable(),
  lastIncrementedAt: z.string().date().nullable(),
  /** True when today still needs every key to keep the streak going. */
  isAtRisk: z.boolean(),
});
export type PodStreak = z.infer<typeof podStreakSchema>;

/** One member's key for their own local today. */
export const todayKeySchema = z.object({
  userId: z.string().uuid(),
  localDate: z.string().date(),
  completed: z.boolean(),
});
export type TodayKey = z.infer<typeof todayKeySchema>;

export const dashboardResponseSchema = z.object({
  pod: podSchema,
  /** Public half of the Pod key (null until the creator's device sets it). */
  podPublicKey: z.string().nullable(),
  members: z.array(podMemberSchema).min(1),
  streak: podStreakSchema,
  todayKeys: z.array(todayKeySchema),
  chat: z.object({
    unreadCount: z.number().int().min(0),
    latestUnreadDoodle: z
      .object({ messageId: z.string().uuid(), senderId: z.string().uuid(), createdAt: isoTimestampSchema })
      .nullable(),
  }),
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
