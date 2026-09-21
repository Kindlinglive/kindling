"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCreateInvite, useSetPodPublicKey } from "@/lib/hooks/queries";
import { generatePodKeypair, storeLocalPodPrivateKey } from "@/lib/crypto";

export function StepHandshake({
  podId,
  memberCount,
  onDone,
}: {
  podId: string;
  memberCount: number;
  onDone: () => void;
}) {
  const createInvite = useCreateInvite();
  const setPublicKey = useSetPodPublicKey(podId);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [passcode, setPasscode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (memberCount >= 2) {
      onDone();
      return;
    }
    if (joinUrl || createInvite.isPending) return;

    (async () => {
      try {
        const keypair = await generatePodKeypair();
        storeLocalPodPrivateKey(podId, keypair.privateKey);
        await setPublicKey.mutateAsync(keypair.publicKey);

        const invite = await createInvite.mutateAsync({ podId });
        setJoinUrl(`${invite.joinUrl}#k=${keypair.privateKey}`);
        setPasscode(invite.token.replace(/-/g, "").slice(0, 8).toUpperCase());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't create your invite.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberCount, podId]);

  const copyLink = async () => {
    if (!joinUrl) return;
    await navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (memberCount >= 2) return null;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-fg">Invite your partner</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share this link, or read them the passcode over the phone.
        </p>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {joinUrl ? (
        <>
          <div className="rounded-xl border border-border bg-muted p-4">
            <p className="break-all font-mono text-xs text-fg">{joinUrl}</p>
          </div>
          <Button type="button" variant="outline" onClick={copyLink}>
            {copied ? "Copied!" : "Copy link"}
          </Button>

          <div className="text-center">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Passcode</p>
            <p className="mt-1 font-serif text-3xl font-semibold tracking-widest text-primary">
              {passcode}
            </p>
          </div>

          <div className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-accent/30 p-3 text-sm text-fg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            Waiting for your partner to join…
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Setting things up…</p>
      )}
    </div>
  );
}
