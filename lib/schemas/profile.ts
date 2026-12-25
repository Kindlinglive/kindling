import { z } from "zod";
import { themePreferenceSchema, isoTimestampSchema } from "./common";

/** Storage path inside the avatars bucket: "{user id}/avatar-….ext". */
export const avatarPathSchema = z
  .string()
  .max(200)
  .regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/, "Invalid avatar path");

export const profileSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1).max(80),
  /** Same-origin image route (/api/avatars/{user}), never a bearer URL. */
  avatarUrl: z.string().nullable(),
  pronouns: z.string().max(40).nullable(),
  timezone: z.string().min(1), // IANA timezone, e.g. "America/Chicago"
  themePreference: themePreferenceSchema,
  createdAt: isoTimestampSchema,
});
export type Profile = z.infer<typeof profileSchema>;

export const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  avatarPath: avatarPathSchema.nullable().optional(),
  pronouns: z.string().max(40).nullable().optional(),
  timezone: z.string().min(1).optional(),
  themePreference: themePreferenceSchema.optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const createProfileSchema = z.object({
  displayName: z.string().min(1).max(80),
  avatarPath: avatarPathSchema.nullable().optional(),
  pronouns: z.string().max(40).nullable().optional(),
  timezone: z.string().min(1),
});
export type CreateProfileInput = z.infer<typeof createProfileSchema>;
