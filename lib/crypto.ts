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
 * This means the private key currently lives only on the device(s) that
 * were present for pod creation/joining -- there is no multi-device key
 * sync yet. That's a deliberate scope cut for this phase; see
 * /docs/decisions.md.
 *
 * When encrypted media ships (voice notes, doodles in pod-media/{pod_id}/):
 * do NOT reuse the avatar pattern in components/onboarding/step-profile.tsx
 * (a 1-year signed URL stored in the row). Store the storage path, re-sign
 * on read with a short expiry, and delete the pod-media/{pod_id}/ prefix on
 * dissolve -- dissolve_pod() currently deletes only database rows.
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
