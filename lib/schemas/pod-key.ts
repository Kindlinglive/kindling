import { z } from "zod";
import { isoTimestampSchema } from "./common";

const b64 = z.string().regex(/^[A-Za-z0-9_-]+$/);

export const keyRequestSchema = z.object({
  id: z.string().uuid(),
  requesterId: z.string().uuid(),
  devicePublicKey: b64,
  /** Pod key sealed to the requesting device; null until someone approves. */
  sealedKey: b64.nullable(),
  createdAt: isoTimestampSchema,
});
export type KeyRequest = z.infer<typeof keyRequestSchema>;

export const keyRequestsResponseSchema = z.object({
  requests: z.array(keyRequestSchema),
  /** True while the Pod has no encrypted content, so it can safely start over with a new key. */
  canReset: z.boolean(),
});

export const createKeyRequestSchema = z.object({ devicePublicKey: b64.min(40).max(64) });
export const approveKeyRequestSchema = z.object({ sealedKey: b64.min(40).max(200) });
export const resetPodKeySchema = z.object({ publicKey: b64.min(40).max(64) });
