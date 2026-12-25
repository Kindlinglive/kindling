"use client";

import { forgetLocalPodKeys } from "@/lib/crypto";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDissolvePod } from "@/lib/hooks/queries";

const CONFIRMATION_PHRASE = "DISSOLVE OUR POD";

export function DissolvePodDialog({ podId }: { podId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const dissolvePod = useDissolvePod(podId);

  const onConfirm = async () => {
    setError(null);
    try {
      await dissolvePod.mutateAsync({ confirmationPhrase: confirmation });
      forgetLocalPodKeys(podId);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't dissolve the Pod.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="danger">Dissolve Pod</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>This can&apos;t be undone</DialogTitle>
        <DialogDescription>
          Dissolving your Pod permanently deletes everything in it &mdash; for every member, not just
          you. Type <span className="font-mono font-semibold text-fg">{CONFIRMATION_PHRASE}</span> to
          confirm.
        </DialogDescription>
        {/* Must match the "When you dissolve a Pod" section of app/(marketing)/privacy/page.tsx
            and "Backup retention" in /docs/decisions.md. */}
        <p className="mt-2 text-sm text-muted-foreground">
          We keep no backups we could restore it from. Our hosts&apos; own short-lived logs and
          recovery copies expire on their schedule.{" "}
          <Link href="/privacy" className="underline">
            Details
          </Link>
        </p>

        <Input
          className="mt-4"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          placeholder={CONFIRMATION_PHRASE}
        />

        {error && <p className="mt-2 text-sm text-danger">{error}</p>}

        <Button
          className="mt-4 w-full"
          variant="danger"
          disabled={confirmation !== CONFIRMATION_PHRASE || dissolvePod.isPending}
          onClick={onConfirm}
        >
          {dissolvePod.isPending ? "Dissolving…" : "Permanently dissolve this Pod"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
