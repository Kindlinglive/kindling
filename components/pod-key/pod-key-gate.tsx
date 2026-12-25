"use client";

import type { ReactNode } from "react";
import { usePodKey } from "@/lib/pod-key";
import { RestoreKeyCard } from "@/components/pod-key/restore-key-card";

/**
 * Renders `children(privateKey)` only once this device holds the verified
 * Pod key; otherwise shows how to get it. Nothing encrypted is read or
 * written without passing through here.
 */
export function PodKeyGate({
  podId,
  publicKey,
  children,
}: {
  podId: string;
  publicKey: string | null;
  children: (privateKey: string) => ReactNode;
}) {
  const key = usePodKey(podId, publicKey);

  if (key.status === "checking") return <p className="text-sm text-muted-foreground">Unlocking…</p>;
  if (key.status === "unpublished" || publicKey === null) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
        Your Pod&apos;s encryption key hasn&apos;t been set up yet. Whoever created the Pod can finish it by
        opening Kindling on the device they used.
      </p>
    );
  }
  if (key.status === "missing" || key.status === "mismatch") {
    return <RestoreKeyCard podId={podId} publicKey={publicKey} reason={key.status} />;
  }
  return <>{children(key.privateKey)}</>;
}
