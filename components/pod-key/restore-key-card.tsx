"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { restorePodKey } from "@/lib/pod-key";

export function RestoreKeyCard({
  podId,
  publicKey,
  reason,
}: {
  podId: string;
  publicKey: string;
  reason: "missing" | "mismatch";
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await restorePodKey(podId, publicKey, input);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't restore that key.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-testid="restore-key-card">
      <CardHeader>
        <CardTitle>Unlock your Pod on this device</CardTitle>
        <KeyRound className="h-5 w-5 text-primary" />
      </CardHeader>
      <p className="text-sm text-muted-foreground">
        {reason === "missing"
          ? "Your Pod's messages are end-to-end encrypted, and this device doesn't have the Pod key yet."
          : "The key saved on this device doesn't match your Pod, so it can't open your messages."}{" "}
        Paste the recovery code from Settings on a device that already has it. Your invite link works too.
      </p>
      <form className="mt-4 flex flex-col gap-3" onSubmit={onRestore}>
        <Label htmlFor="recovery-code">Recovery code</Label>
        <textarea
          id="recovery-code"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={3}
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-xl border border-border bg-bg p-3 font-mono text-sm text-fg focus:outline-none focus:ring-2 focus:ring-primary"
          placeholder="XXXX-XXXX-XXXX-…"
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" size="sm" className="self-start" disabled={busy || !input.trim()}>
          {busy ? "Checking…" : "Unlock"}
        </Button>
      </form>
    </Card>
  );
}
