import { z } from "zod";
import { isoTimestampSchema } from "./common";

export const pillarSchema = z.enum(["skillsets", "sensory_swaps", "perspective_games", "playful_debates"]);
export type Pillar = z.infer<typeof pillarSchema>;

export const PILLAR_LABELS: Record<Pillar, string> = {
  skillsets: "Skillsets",
  sensory_swaps: "Sensory Swaps",
  perspective_games: "Perspective Games",
  playful_debates: "Playful Debates",
};

export const expeditionTypeSchema = z.enum(["prompt", "quiz", "debate", "skill_challenge"]);
export type ExpeditionType = z.infer<typeof expeditionTypeSchema>;

// Per-type content, as seeded in migration 0006.
export const promptContentSchema = z.object({ question: z.string(), hint: z.string().optional() });
export const quizContentSchema = z.object({ question: z.string(), options: z.array(z.string()).min(2) });
export const debateContentSchema = z.object({
  opening: z.string(),
  format: z.enum(["arena", "story"]),
  turnHint: z.string(),
});
export const skillContentSchema = z.object({
  steps: z
    .array(
      z.object({
        title: z.string(),
        body: z.string(),
        /** Optional timer for this step. */
        seconds: z.number().int().positive().max(1800).optional(),
        /** Optional visual guide ("box-breath": animated breathing square). */
        guide: z.enum(["box-breath"]).optional(),
      })
    )
    .min(1),
  doneLabel: z.string(),
});

export const expeditionSchema = z.object({
  id: z.string(),
  pillar: pillarSchema,
  type: expeditionTypeSchema,
  title: z.string(),
  summary: z.string(),
  content: z.unknown(),
});
export type Expedition = z.infer<typeof expeditionSchema>;

export const libraryResponseSchema = z.object({ expeditions: z.array(expeditionSchema) });

export const contributionKindSchema = z.enum(["response", "answer", "guess", "turn", "confirm"]);

export const contributionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  kind: contributionKindSchema,
  seq: z.number().int().min(0),
  /** Encrypted with the Pod key (purpose "expedition:contribution", item = id). Null for "confirm". */
  ciphertext: z.string().nullable(),
  createdAt: isoTimestampSchema,
});
export type Contribution = z.infer<typeof contributionSchema>;

export const sessionStateSchema = z.enum(["pending", "in_progress", "completed"]);

export const sessionViewSchema = z.object({
  session: z.object({
    id: z.string().uuid(),
    assignedFor: z.string().date(),
    state: sessionStateSchema,
    leadUserId: z.string().uuid().nullable(),
    revealMode: z.enum(["on_complete", "live"]),
    completedAt: isoTimestampSchema.nullable(),
  }),
  expedition: expeditionSchema,
  /** Today's rotated member order: debate turn order; [0] is the quiz answerer. */
  turnOrder: z.array(z.string().uuid()),
  /** Mine always; others' once revealed (completed, or live for debates). */
  contributions: z.array(contributionSchema),
  /** Who has contributed so far (ids only, so progress shows before the reveal). */
  contributedUserIds: z.array(z.string().uuid()),
});
export type SessionView = z.infer<typeof sessionViewSchema>;

export const submitContributionSchema = z.object({
  id: z.string().uuid(),
  ciphertext: z.string().max(12_000).nullable(),
});

export const swapExpeditionSchema = z.object({ expeditionId: z.string().min(1).max(100) });

// Decrypted payloads (client-only shapes, versioned implicitly by kind).
export const responsePayloadSchema = z.object({ text: z.string().min(1).max(2000) });
export const answerPayloadSchema = z.object({ option: z.number().int().min(0) });
export const turnPayloadSchema = z.object({ text: z.string().min(1).max(2000) });
