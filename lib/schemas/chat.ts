import { z } from "zod";
import { isoTimestampSchema } from "./common";

export const chatKindSchema = z.enum(["text", "voice", "doodle", "activity"]);
export type ChatKind = z.infer<typeof chatKindSchema>;

/** Limits (also enforced in SQL / Storage, see migration 0007 and /docs/decisions.md). */
export const CHAT_LIMITS = {
  textChars: 4000,
  voiceMaxMs: 60_000,
  voiceMaxBytes: 1_572_864,
  doodleMaxCiphertext: 150_000,
} as const;

export const chatMessageSchema = z.object({
  id: z.string().uuid(),
  senderId: z.string().uuid().nullable(),
  kind: chatKindSchema,
  ciphertext: z.string().nullable(),
  mediaPath: z.string().nullable(),
  mediaBytes: z.number().int().nullable(),
  sessionId: z.string().uuid().nullable(),
  createdAt: isoTimestampSchema,
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatListResponseSchema = z.object({
  messages: z.array(chatMessageSchema), // oldest first
  hasMore: z.boolean(),
});

export const sendChatMessageSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(["text", "voice", "doodle"]),
  ciphertext: z.string().min(1).max(CHAT_LIMITS.doodleMaxCiphertext),
  mediaPath: z.string().max(200).optional(),
});
export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;

// Decrypted payloads.
export const textPayloadSchema = z.object({ text: z.string().min(1).max(CHAT_LIMITS.textChars) });
export const voiceMetaSchema = z.object({
  mime: z.string().max(100),
  durationMs: z.number().int().min(0).max(CHAT_LIMITS.voiceMaxMs + 2000),
  peaks: z.array(z.number().min(0).max(1)).max(128),
});
export type VoiceMeta = z.infer<typeof voiceMetaSchema>;

/** Vector doodle: points normalized to 0..1 of the pad, so it renders at any size. */
export const doodleSchema = z.object({
  v: z.literal(1),
  aspect: z.number().positive().max(4), // height / width
  bg: z.string().max(20),
  strokes: z
    .array(
      z.object({
        c: z.string().max(20),
        w: z.number().positive().max(0.1), // width, fraction of pad width
        p: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(4)])).min(1),
      })
    )
    .max(500),
});
export type Doodle = z.infer<typeof doodleSchema>;
