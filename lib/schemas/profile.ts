import { z } from "zod";
import { themePreferenceSchema, isoTimestampSchema } from "./common";

export const profileSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1).max(80),
  avatarUrl: z.string().url().nullable(),
  pronouns: z.string().max(40).nullable(),
  timezone: z.string().min(1), // IANA timezone, e.g. "America/Chicago"
  themePreference: themePreferenceSchema,
  createdAt: isoTimestampSchema,
});
export type Profile = z.infer<typeof profileSchema>;

export const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  pronouns: z.string().max(40).nullable().optional(),
  timezone: z.string().min(1).optional(),
  themePreference: themePreferenceSchema.optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const createProfileSchema = z.object({
  displayName: z.string().min(1).max(80),
  avatarUrl: z.string().url().nullable().optional(),
  pronouns: z.string().max(40).nullable().optional(),
  timezone: z.string().min(1),
});
export type CreateProfileInput = z.infer<typeof createProfileSchema>;
