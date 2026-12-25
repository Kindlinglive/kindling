"use client";

import { UserPlus } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { InviteLinkPanel } from "@/components/onboarding/invite-link-panel";
import { PodKeyUnavailableError, useInviteLink } from "@/lib/hooks/use-invite-link";

/** Shown while a Trio (or Custom) Pod still has open seats. */
export function InviteMemberCard({
  podId,
  podPublicKey,
  openSeats,
}: {
  podId: string;
  podPublicKey: string | null;
  openSeats: number;
}) {
  const invite = useInviteLink(podId, podPublicKey);

  return (
    <Card data-testid="invite-member-card">
      <CardHeader>
        <CardTitle>Invite another member</CardTitle>
        <UserPlus className="h-5 w-5 text-primary" />
      </CardHeader>
      <p className="mb-4 text-sm text-muted-foreground">
        {openSeats === 1 ? "There's one seat left in your Pod." : `There are ${openSeats} seats left in your Pod.`}{" "}
        The link carries your Pod key, so only share it with the person who&apos;s joining. Each link works once.
      </p>
      {invite.error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {invite.error instanceof PodKeyUnavailableError
            ? "This device doesn't have your Pod key yet. Unlock it with your recovery code above first."
            : invite.error.message}
        </p>
      )}
      {invite.link ? (
        <InviteLinkPanel link={invite.link} />
      ) : (
        <Button type="button" size="sm" disabled={invite.pending} onClick={() => void invite.create()}>
          {invite.pending ? "Creating…" : "Create invite link"}
        </Button>
      )}
    </Card>
  );
}
