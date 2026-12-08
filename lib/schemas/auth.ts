import { z } from "zod";

export const signUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters."),
  /** Where the confirmation email should land, e.g. an invite's /join/[token]. Sanitized server-side. */
  next: z.string().max(512).optional(),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const authResponseSchema = z.object({ ok: z.literal(true) });

export const signUpResponseSchema = z.object({
  ok: z.literal(true),
  sessionCreated: z.boolean(),
});
