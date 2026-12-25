"use client";

import { useCallback, useState } from "react";
import { useCreateInvite, useSetPodPublicKey } from "@/lib/hooks/queries";
import { generatePodKeypair, getLocalPodPrivateKey, storeLocalPodPrivateKey } from "@/lib/crypto";
import { derivePublicKey } from "@/lib/e2ee";
import { notifyPodKeyChanged } from "@/lib/pod-key";

export type InviteLink = { joinUrl: string; passcode: string };

export class PodKeyUnavailableError extends Error {
  constructor() {
    super("This device doesn't have your Pod key, so it can't invite anyone yet.");
    this.name = "PodKeyUnavailableError";
  }
}

/**
 * Creates an invite link that carries the Pod private key in its fragment.
 *
 * The Pod key is created once, by the first device that needs it, and
 * reused from then on. The previous onboarding code generated a fresh
 * keypair on every visit and overwrote the public key, which would orphan
 * every message encrypted under the old one (and, for a Trio, give the
 * third member a different key from the first two). The server now refuses
 * that overwrite too (migration 0008).
 */
export function useInviteLink(podId: string, serverPublicKey: string | null) {
  const createInvite = useCreateInvite();
  const setPublicKey = useSetPodPublicKey(podId);
  const [link, setLink] = useState<InviteLink | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [pending, setPending] = useState(false);

  const create = useCallback(async () => {
    setPending(true);
    setError(null);
    try {
      let privateKey = getLocalPodPrivateKey(podId);

      if (serverPublicKey === null) {
        // Nobody has published a key yet: publish this device's (or a new) one.
        if (!privateKey) {
          const pair = await generatePodKeypair();
          privateKey = pair.privateKey;
          storeLocalPodPrivateKey(podId, privateKey);
        }
        await setPublicKey.mutateAsync(await derivePublicKey(privateKey));
        notifyPodKeyChanged();
      } else if (!privateKey || (await derivePublicKey(privateKey)) !== serverPublicKey) {
        throw new PodKeyUnavailableError();
      }

      const invite = await createInvite.mutateAsync({ podId });
      const next = {
        joinUrl: `${invite.joinUrl}#k=${privateKey}`,
        passcode: invite.token.replace(/-/g, "").slice(0, 8).toUpperCase(),
      };
      setLink(next);
      return next;
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Couldn't create your invite."));
      return null;
    } finally {
      setPending(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podId, serverPublicKey]);

  return { link, error, pending, create };
}
