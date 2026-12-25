"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { InviteLink } from "@/lib/hooks/use-invite-link";

export function InviteLinkPanel({ link }: { link: InviteLink }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-border bg-muted p-4">
        <p data-testid="invite-link" className="break-all font-mono text-xs text-fg">{link.joinUrl}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          await navigator.clipboard.writeText(link.joinUrl);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied!" : "Copy link"}
      </Button>
      <div className="text-center">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Passcode</p>
        <p className="mt-1 font-serif text-3xl font-semibold tracking-widest text-primary">{link.passcode}</p>
      </div>
    </div>
  );
}
