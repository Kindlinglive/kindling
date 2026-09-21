import { z } from "zod";

/** Every authenticated API route returns errors in this shape. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const ERROR_CODES = {
  UNAUTHENTICATED: "unauthenticated",
  NOT_FOUND: "not_found",
  FORBIDDEN: "forbidden",
  VALIDATION_FAILED: "validation_failed",
  CONFLICT: "conflict",
  INTERNAL: "internal_error",
} as const;

export function apiError(code: string, message: string) {
  return { error: { code, message } };
}

export const podStructureSchema = z.enum(["couple", "trio", "custom"]);
export type PodStructure = z.infer<typeof podStructureSchema>;

export const themePreferenceSchema = z.enum(["light", "dark", "system"]);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;
