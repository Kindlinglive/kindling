"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { InviteLinkPanel } from "@/components/onboarding/invite-link-panel";
import { RestoreKeyCard } from "@/components/pod-key/restore-key-card";
import { PodKeyUnavailableError, useInviteLink } from "@/lib/hooks/use-invite-link";
import type { PodStructure } from "@/lib/schemas/common";

export function StepHandshake({
  podId,
  podPublicKey,
  structure,
  memberCount,
  onDone,
}: {
  podId: string;
  podPublicKey: string | null;
  structure: PodStructure;
  memberCount: number;
  onDone: () => void;
}) {
  const invite = useInviteLink(podId, podPublicKey);
  const started = useRef(false);

  useEffect(() => {
    if (memberCount >= 2) {
      onDone();
      return;
    }
    if (started.current) return;
    started.current = true;
    void invite.create();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberCount]);

  if (memberCount >= 2) return null;

  const who = structure === "couple" ? "your partner" : "your people";

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-fg">Invite {who}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share this link, or read them the passcode over the phone.
          {structure === "trio" &&
            " Each link works once. Once the first person joins you can carry on, and invite your third from Settings."}
        </p>
      </div>

      {invite.error instanceof PodKeyUnavailableError && podPublicKey ? (
        <>
          <RestoreKeyCard podId={podId} publicKey={podPublicKey} reason="missing" />
          <Button type="button" variant="outline" onClick={() => void invite.create()}>
            Try again
          </Button>
        </>
      ) : invite.error ? (
        <p className="text-sm text-danger">{invite.error.message}</p>
      ) : null}

      {invite.link ? (
        <>
          <InviteLinkPanel link={invite.link} />
          <div className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-accent/30 p-3 text-sm text-fg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            Waiting for {who} to join…
          </div>
        </>
      ) : (
        !invite.error && <p className="text-sm text-muted-foreground">Setting things up…</p>
      )}
    </div>
  );
}
