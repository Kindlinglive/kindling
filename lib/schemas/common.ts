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

/**
 * Timestamps read straight from Postgres `timestamptz` columns (via
 * PostgREST) come back with a numeric UTC offset, e.g.
 * "2026-09-21T10:15:23.123456+00:00" -- not the "Z"-suffixed, exactly
 * millisecond-precision string Zod's `.datetime()` expects by default.
 * `offset: true` accepts that shape; use this everywhere a schema field is
 * a raw DB timestamp instead of repeating the option at every call site.
 */
export const isoTimestampSchema = z.string().datetime({ offset: true });

export const themePreferenceSchema = z.enum(["light", "dark", "system"]);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;
