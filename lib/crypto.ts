import sodium from "libsodium-wrappers";

/**
 * E2EE key-management foundation (§7). Chat/voice notes/doodles ship in a
 * later phase, but the key material generated here is what they'll encrypt
 * against, so the boundary needs to be right from day one:
 *
 *   - Each Pod gets one crypto_box keypair, generated client-side by
 *     whichever member creates the Pod.
 *   - The PUBLIC key is uploaded to Postgres (pod_keys.public_key) via the
 *     set_pod_public_key RPC.
 *   - The PRIVATE key is never sent to any server. It is base64-encoded into
 *     the invite link's URL fragment (`#k=...`), which browsers never
 *     transmit to a server on navigation, and every accepting member reads
 *     it from `location.hash` and stores it in their own localStorage.
 *
 * Other devices get the key from a recovery code (Settings → "Your Pod key")
 * or the invite link, both verified against the public key: see lib/e2ee.ts,
 * lib/pod-key.ts and /docs/decisions.md ("Phase 2 design: E2EE content and
 * key recovery"). Content encryption itself lives in lib/e2ee.ts. Encrypted
 * media is fetched with the member's own session (never signed URLs), and
 * Dissolve empties pod-media/{pod_id}/ before deleting rows.
 */

let ready: Promise<void> | null = null;
function ensureReady() {
  if (!ready) ready = sodium.ready;
  return ready;
}

export type PodKeypair = {
  publicKey: string; // base64
  privateKey: string; // base64
};

export async function generatePodKeypair(): Promise<PodKeypair> {
  await ensureReady();
  const pair = sodium.crypto_box_keypair();
  return {
    publicKey: sodium.to_base64(pair.publicKey),
    privateKey: sodium.to_base64(pair.privateKey),
  };
}

const LOCAL_KEY_PREFIX = "kindling-pod-privkey:";

export function storeLocalPodPrivateKey(podId: string, privateKeyBase64: string) {
  window.localStorage.setItem(`${LOCAL_KEY_PREFIX}${podId}`, privateKeyBase64);
}

export function getLocalPodPrivateKey(podId: string): string | null {
  return window.localStorage.getItem(`${LOCAL_KEY_PREFIX}${podId}`);
}

/**
 * Forgets Pod keys on this device. Called after Dissolve (one Pod) and when
 * the signed-in user turns out to have no Pod at all (every key), so a
 * dissolved Pod's ciphertext, wherever copies of it survive, has no key
 * left to open it.
 */
export function forgetLocalPodKeys(podId?: string) {
  if (podId) {
    window.localStorage.removeItem(`${LOCAL_KEY_PREFIX}${podId}`);
    return;
  }
  for (const k of Object.keys(window.localStorage)) {
    if (k.startsWith(LOCAL_KEY_PREFIX)) window.localStorage.removeItem(k);
  }
}
