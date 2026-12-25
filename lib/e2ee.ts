import sodium from "libsodium-wrappers";

/**
 * Pod content encryption (Phase 2). Design: /docs/decisions.md, "Phase 2
 * design: E2EE content and key recovery". In short:
 *
 *   content key K = BLAKE2b-256(key = Pod private key, msg = CONTENT_KEY_CONTEXT)
 *   each item    = XChaCha20-Poly1305(K, random 24-byte nonce,
 *                   AD = "kindling/v1/{podId}/{purpose}/{itemId}")
 *   stored as    "v1." + base64url(nonce || ciphertext)
 *
 * Only Pod members hold the private key, so only they can derive K: the
 * server can neither read nor forge content. The AD binds every ciphertext
 * to its Pod, field and row, so it can't be replayed elsewhere.
 */

const CONTENT_KEY_CONTEXT = "kindling/pod-content/v1";
const PREFIX = "v1.";

export type CipherPurpose =
  | "chat:text"
  | "chat:doodle"
  | "chat:voice-meta"
  | "chat:voice-blob"
  | "expedition:contribution";

export type PodCipherContext = {
  podId: string;
  privateKey: string; // base64url, as stored in localStorage
  purpose: CipherPurpose;
  itemId: string; // the row's client-generated UUID
};

let ready: Promise<void> | null = null;
function ensureReady() {
  if (!ready) ready = sodium.ready;
  return ready;
}

const keyCache = new Map<string, Uint8Array>();

// TextEncoder (and callers in other JS realms, e.g. jsdom) can hand back a
// Uint8Array that fails libsodium's instanceof check; copy into a native one.
function bytes(input: ArrayLike<number>): Uint8Array {
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

function utf8(text: string): Uint8Array {
  return bytes(new TextEncoder().encode(text));
}

function contentKey(privateKey: string): Uint8Array {
  let k = keyCache.get(privateKey);
  if (!k) {
    k = sodium.crypto_generichash(32, utf8(CONTENT_KEY_CONTEXT), sodium.from_base64(privateKey));
    keyCache.set(privateKey, k);
  }
  return k;
}

function associatedData(ctx: PodCipherContext): Uint8Array {
  return utf8(`kindling/v1/${ctx.podId}/${ctx.purpose}/${ctx.itemId}`);
}

/** Binary envelope (nonce || ciphertext), for blobs in Storage such as voice notes. */
export async function encryptBlob(ctx: PodCipherContext, plaintext: Uint8Array): Promise<Uint8Array> {
  await ensureReady();
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const sealed = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
    bytes(plaintext),
    associatedData(ctx),
    null,
    nonce,
    contentKey(ctx.privateKey)
  );
  const out = new Uint8Array(nonce.length + sealed.length);
  out.set(nonce, 0);
  out.set(sealed, nonce.length);
  return out;
}

export async function decryptBlob(ctx: PodCipherContext, blob: Uint8Array): Promise<Uint8Array> {
  await ensureReady();
  const raw = bytes(blob);
  const n = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  if (raw.length <= n) throw new Error("Ciphertext too short");
  return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
    null,
    raw.subarray(n),
    associatedData(ctx),
    raw.subarray(0, n),
    contentKey(ctx.privateKey)
  );
}

export async function encryptBytes(ctx: PodCipherContext, plaintext: Uint8Array): Promise<string> {
  await ensureReady();
  return PREFIX + sodium.to_base64(await encryptBlob(ctx, plaintext));
}

export async function decryptBytes(ctx: PodCipherContext, envelope: string): Promise<Uint8Array> {
  await ensureReady();
  if (!envelope.startsWith(PREFIX)) throw new Error("Unsupported ciphertext version");
  return decryptBlob(ctx, sodium.from_base64(envelope.slice(PREFIX.length)));
}

export async function encryptJson(ctx: PodCipherContext, value: unknown): Promise<string> {
  await ensureReady();
  return encryptBytes(ctx, utf8(JSON.stringify(value)));
}

export async function decryptJson<T = unknown>(ctx: PodCipherContext, envelope: string): Promise<T> {
  await ensureReady();
  return JSON.parse(new TextDecoder().decode(await decryptBytes(ctx, envelope))) as T;
}

/** Re-derives the Pod public key from its private key, to verify a restored key. */
export async function derivePublicKey(privateKey: string): Promise<string> {
  await ensureReady();
  return sodium.to_base64(sodium.crypto_scalarmult_base(sodium.from_base64(privateKey)));
}

// ---------------------------------------------------------------------------
// Recovery code: 32-byte key + 1-byte BLAKE2b checksum, Crockford base32,
// grouped in 4s. Case-insensitive; O->0 and I/L->1 are accepted on input.
// ---------------------------------------------------------------------------

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text: string): Uint8Array {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of text) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid character "${ch}" in recovery code`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function normalizeCode(code: string): string {
  return code
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

export async function encodeRecoveryCode(privateKey: string): Promise<string> {
  await ensureReady();
  const key = sodium.from_base64(privateKey);
  const check = sodium.crypto_generichash(16, key, null).subarray(0, 1);
  const payload = new Uint8Array(key.length + 1);
  payload.set(key, 0);
  payload.set(check, key.length);
  return base32Encode(payload).match(/.{1,4}/g)!.join("-");
}

/** Returns the base64url private key, or throws if the code is malformed or fails its checksum. */
export async function decodeRecoveryCode(code: string): Promise<string> {
  await ensureReady();
  const bytes = base32Decode(normalizeCode(code));
  if (bytes.length !== 33) throw new Error("That recovery code is the wrong length. Check for missing characters.");
  const key = bytes.subarray(0, 32);
  const expected = sodium.crypto_generichash(16, key, null)[0];
  if (bytes[32] !== expected) throw new Error("That recovery code doesn't check out. Look for a typo.");
  return sodium.to_base64(key);
}

// ---------------------------------------------------------------------------
// Device key sharing (migration 0010). A new device makes a throwaway X25519
// keypair; a member who has the Pod key seals it to that public key with
// crypto_box_seal. Only the new device can open it.
// ---------------------------------------------------------------------------

export async function generateDeviceKeypair(): Promise<{ publicKey: string; privateKey: string }> {
  await ensureReady();
  const pair = sodium.crypto_box_keypair();
  return { publicKey: sodium.to_base64(pair.publicKey), privateKey: sodium.to_base64(pair.privateKey) };
}

export async function sealPodKeyForDevice(podPrivateKey: string, devicePublicKey: string): Promise<string> {
  await ensureReady();
  return sodium.to_base64(
    sodium.crypto_box_seal(sodium.from_base64(podPrivateKey), sodium.from_base64(devicePublicKey))
  );
}

export async function openSealedPodKey(
  sealed: string,
  device: { publicKey: string; privateKey: string }
): Promise<string> {
  await ensureReady();
  return sodium.to_base64(
    sodium.crypto_box_seal_open(
      sodium.from_base64(sealed),
      sodium.from_base64(device.publicKey),
      sodium.from_base64(device.privateKey)
    )
  );
}

/**
 * Six digits both screens show for a key request. If the server swapped in
 * its own device key, the approver would see a different code.
 */
export async function deviceVerificationCode(devicePublicKey: string): Promise<string> {
  await ensureReady();
  const h = sodium.crypto_generichash(8, utf8(`kindling/device-code/v1/${devicePublicKey}`), null);
  const n = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0;
  const digits = String(n % 1_000_000).padStart(6, "0");
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}
