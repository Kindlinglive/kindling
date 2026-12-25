"use client";

import { useEffect, useState } from "react";
import { getLocalPodPrivateKey, storeLocalPodPrivateKey } from "@/lib/crypto";
import { decodeRecoveryCode, derivePublicKey, generateDeviceKeypair } from "@/lib/e2ee";

/**
 * This device's copy of the Pod private key, checked against the Pod's
 * public key on the server. Every encrypted surface (Chat, Explore) goes
 * through this: "missing" and "mismatch" both mean "show the restore card",
 * never "encrypt with whatever we have".
 */
export type PodKeyState =
  | { status: "checking" }
  | { status: "ready"; privateKey: string }
  | { status: "missing" }
  | { status: "mismatch" }
  | { status: "unpublished" }; // the Pod has no public key yet

const CHANGED_EVENT = "kindling-pod-key-changed";

export function usePodKey(podId: string | undefined, publicKey: string | null | undefined): PodKeyState {
  const [state, setState] = useState<PodKeyState>({ status: "checking" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(CHANGED_EVENT, bump);
    window.addEventListener("storage", bump); // another tab restored it
    return () => {
      window.removeEventListener(CHANGED_EVENT, bump);
      window.removeEventListener("storage", bump);
    };
  }, []);

  useEffect(() => {
    if (!podId || publicKey === undefined) return;
    let cancelled = false;
    (async () => {
      const next: PodKeyState = await (async () => {
        if (publicKey === null) return { status: "unpublished" } as const;
        const local = getLocalPodPrivateKey(podId);
        if (!local) return { status: "missing" } as const;
        try {
          return (await derivePublicKey(local)) === publicKey
            ? ({ status: "ready", privateKey: local } as const)
            : ({ status: "mismatch" } as const);
        } catch {
          return { status: "mismatch" } as const;
        }
      })();
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [podId, publicKey, version]);

  return state;
}

/**
 * Accepts a recovery code, a full invite link (`...#k=...`) or a bare key,
 * verifies it belongs to this Pod, then stores it on this device.
 */
export async function restorePodKey(podId: string, publicKey: string, input: string): Promise<void> {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Paste your recovery code first.");

  let privateKey: string;
  const fromLink = trimmed.match(/[#&]k=([^&\s]+)/);
  if (fromLink) {
    privateKey = decodeURIComponent(fromLink[1]);
  } else if (/^[A-Za-z0-9_-]{43}$/.test(trimmed) && !trimmed.includes("-")) {
    privateKey = trimmed;
  } else {
    privateKey = await decodeRecoveryCode(trimmed);
  }

  await storeVerifiedPodKey(podId, publicKey, privateKey);
}

/** Stores a Pod private key only if it matches the Pod's public key. */
export async function storeVerifiedPodKey(podId: string, publicKey: string, privateKey: string) {
  let derived: string;
  try {
    derived = await derivePublicKey(privateKey);
  } catch {
    throw new Error("That doesn't look like a Kindling key.");
  }
  if (derived !== publicKey) {
    throw new Error("That key belongs to a different Pod. Check you copied the right code.");
  }
  storeLocalPodPrivateKey(podId, privateKey);
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

const DEVICE_KEY_PREFIX = "kindling-device-key:";

/** This device's throwaway keypair for receiving the Pod key (kept across reloads). */
export async function getOrCreateDeviceKeypair(podId: string): Promise<{ publicKey: string; privateKey: string }> {
  const stored = window.localStorage.getItem(DEVICE_KEY_PREFIX + podId);
  if (stored) {
    try {
      return JSON.parse(stored) as { publicKey: string; privateKey: string };
    } catch {
      /* fall through and replace it */
    }
  }
  const pair = await generateDeviceKeypair();
  window.localStorage.setItem(DEVICE_KEY_PREFIX + podId, JSON.stringify(pair));
  return pair;
}

export function peekDeviceKeypair(podId: string): { publicKey: string; privateKey: string } | null {
  const stored = window.localStorage.getItem(DEVICE_KEY_PREFIX + podId);
  if (!stored) return null;
  try {
    return JSON.parse(stored) as { publicKey: string; privateKey: string };
  } catch {
    return null;
  }
}

export function forgetDeviceKeypair(podId: string) {
  window.localStorage.removeItem(DEVICE_KEY_PREFIX + podId);
}

export function notifyPodKeyChanged() {
  window.dispatchEvent(new Event(CHANGED_EVENT));
}
