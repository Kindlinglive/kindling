import { beforeAll, describe, expect, it } from "vitest";
import { generatePodKeypair } from "@/lib/crypto";
import {
  decryptBlob,
  decryptBytes,
  decryptJson,
  derivePublicKey,
  encodeRecoveryCode,
  decodeRecoveryCode,
  encryptBlob,
  encryptBytes,
  encryptJson,
  type PodCipherContext,
} from "@/lib/e2ee";

let keys: { publicKey: string; privateKey: string };
let other: { publicKey: string; privateKey: string };
const podId = "11111111-1111-1111-1111-111111111111";
const itemId = "22222222-2222-2222-2222-222222222222";

beforeAll(async () => {
  keys = await generatePodKeypair();
  other = await generatePodKeypair();
});

const ctx = (overrides: Partial<PodCipherContext> = {}): PodCipherContext => ({
  podId,
  privateKey: keys.privateKey,
  purpose: "chat:text",
  itemId,
  ...overrides,
});

describe("pod content encryption", () => {
  it("round-trips JSON", async () => {
    const sealed = await encryptJson(ctx(), { text: "hello from far away" });
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("hello");
    expect(await decryptJson(ctx(), sealed)).toEqual({ text: "hello from far away" });
  });

  it("uses a fresh nonce every time", async () => {
    const a = await encryptJson(ctx(), { text: "same" });
    const b = await encryptJson(ctx(), { text: "same" });
    expect(a).not.toBe(b);
  });

  it("round-trips bytes (voice audio)", async () => {
    const audio = new Uint8Array([1, 2, 3, 250, 0, 7]);
    const sealed = await encryptBytes(ctx({ purpose: "chat:voice-blob" }), audio);
    expect(Array.from(await decryptBytes(ctx({ purpose: "chat:voice-blob" }), sealed))).toEqual(Array.from(audio));
  });

  it("round-trips a binary blob and rejects it under another message id", async () => {
    const audio = new Uint8Array(4096).map((_, i) => i % 251);
    const c = ctx({ purpose: "chat:voice-blob" });
    const sealed = await encryptBlob(c, audio);
    expect(sealed.length).toBe(audio.length + 24 + 16);
    expect(Array.from(await decryptBlob(c, sealed))).toEqual(Array.from(audio));
    await expect(decryptBlob({ ...c, itemId: "55555555-5555-5555-5555-555555555555" }, sealed)).rejects.toThrow();
  });

  it("rejects a ciphertext moved to another item, purpose or Pod (AD binding)", async () => {
    const sealed = await encryptJson(ctx(), { text: "bound" });
    await expect(decryptJson(ctx({ itemId: "33333333-3333-3333-3333-333333333333" }), sealed)).rejects.toThrow();
    await expect(decryptJson(ctx({ purpose: "chat:doodle" }), sealed)).rejects.toThrow();
    await expect(decryptJson(ctx({ podId: "44444444-4444-4444-4444-444444444444" }), sealed)).rejects.toThrow();
  });

  it("rejects the wrong Pod key and tampered ciphertext", async () => {
    const sealed = await encryptJson(ctx(), { text: "secret" });
    await expect(decryptJson(ctx({ privateKey: other.privateKey }), sealed)).rejects.toThrow();
    const tampered = sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA");
    await expect(decryptJson(ctx(), tampered)).rejects.toThrow();
  });
});

describe("recovery code", () => {
  it("round-trips the private key and matches the public key", async () => {
    const code = await encodeRecoveryCode(keys.privateKey);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{1,4})+$/);
    const decoded = await decodeRecoveryCode(code);
    expect(decoded).toBe(keys.privateKey);
    expect(await derivePublicKey(decoded)).toBe(keys.publicKey);
  });

  it("tolerates lowercase, spaces and look-alike characters", async () => {
    const code = await encodeRecoveryCode(keys.privateKey);
    const messy = ` ${code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l")} `;
    expect(await decodeRecoveryCode(messy)).toBe(keys.privateKey);
  });

  it("rejects a typo via the checksum", async () => {
    const code = await encodeRecoveryCode(keys.privateKey);
    const i = code.indexOf("-") + 1;
    const flipped = code.slice(0, i) + (code[i] === "Z" ? "Y" : "Z") + code.slice(i + 1);
    await expect(decodeRecoveryCode(flipped)).rejects.toThrow(/check/i);
  });
});

describe("device key sharing", () => {
  it("seals the Pod key to a device that alone can open it", async () => {
    const { generateDeviceKeypair, sealPodKeyForDevice, openSealedPodKey } = await import("@/lib/e2ee");
    const device = await generateDeviceKeypair();
    const stranger = await generateDeviceKeypair();
    const sealed = await sealPodKeyForDevice(keys.privateKey, device.publicKey);
    expect(await openSealedPodKey(sealed, device)).toBe(keys.privateKey);
    await expect(openSealedPodKey(sealed, stranger)).rejects.toThrow();
  });

  it("derives a stable six-digit verification code per device", async () => {
    const { generateDeviceKeypair, deviceVerificationCode } = await import("@/lib/e2ee");
    const a = await generateDeviceKeypair();
    const b = await generateDeviceKeypair();
    const code = await deviceVerificationCode(a.publicKey);
    expect(code).toMatch(/^\d{3} \d{3}$/);
    expect(await deviceVerificationCode(a.publicKey)).toBe(code);
    expect(await deviceVerificationCode(b.publicKey)).not.toBe(code);
  });
});
