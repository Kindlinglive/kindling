"use client";

import { useEffect, useState } from "react";
import { KeyRound, Loader2, Smartphone } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { restorePodKey } from "@/lib/pod-key";
import { deviceVerificationCode } from "@/lib/e2ee";
import { useDashboard, useProfile } from "@/lib/hooks/queries";
import { useRequestPodKey, useResetPodKey } from "@/lib/hooks/key-requests";

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "your Pod";
  return `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

export function RestoreKeyCard({
  podId,
  publicKey,
  reason,
}: {
  podId: string;
  publicKey: string;
  reason: "missing" | "mismatch";
}) {
  const dashboard = useDashboard();
  const profile = useProfile();
  const others = (dashboard.data?.members ?? []).filter((m) => m.userId !== profile.data?.id).map((m) => m.displayName);
  const who = joinNames(others);

  const { request, ask, canReset, devicePublicKey } = useRequestPodKey(podId, publicKey);
  const reset = useResetPodKey(podId);
  const [code, setCode] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [showReset, setShowReset] = useState(false);

  useEffect(() => {
    if (!devicePublicKey) return;
    let cancelled = false;
    void deviceVerificationCode(devicePublicKey).then((c) => !cancelled && setCode(c));
    return () => {
      cancelled = true;
    };
  }, [devicePublicKey]);

  const waiting = !!request && !request.sealedKey;

  return (
    <Card data-testid="restore-key-card">
      <CardHeader>
        <CardTitle>Unlock your Pod on this device</CardTitle>
        <KeyRound className="h-5 w-5 text-primary" />
      </CardHeader>
      <p className="text-sm text-muted-foreground">
        {reason === "missing"
          ? "Chat and Expeditions are end-to-end encrypted, so this device needs your Pod's key."
          : "The key saved on this device doesn't match your Pod."}{" "}
        The quickest way: ask {who} to share it. It takes one tap on their side.
      </p>

      {waiting ? (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4" data-testid="key-request-waiting">
          <p className="flex items-center gap-2 text-sm font-medium text-fg">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Waiting for {who} to share the key…
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Ask them to open Kindling. They&apos;ll see a <span className="font-medium text-fg">Share key</span>{" "}
            banner. Their screen should show this code:
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-widest text-primary" data-testid="device-code">
            {code ?? "…"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">This page unlocks by itself as soon as they tap it.</p>
        </div>
      ) : (
        <Button
          type="button"
          className="mt-4"
          disabled={ask.isPending || others.length === 0}
          onClick={() => ask.mutate()}
          data-testid="ask-for-key"
        >
          <Smartphone className="h-4 w-4" />
          {ask.isPending ? "Asking…" : `Ask ${who} to unlock this device`}
        </Button>
      )}
      {ask.error && <p className="mt-2 text-sm text-danger">{ask.error.message}</p>}

      <div className="mt-5 border-t border-border pt-4">
        <button
          type="button"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          onClick={() => setShowCode((v) => !v)}
        >
          I have a recovery code
        </button>
        {showCode && <RecoveryCodeForm podId={podId} publicKey={publicKey} />}
      </div>

      {canReset && (
        <div className="mt-4 border-t border-border pt-4">
          <button
            type="button"
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => setShowReset((v) => !v)}
          >
            Nobody has the key? Start a new one
          </button>
          {showReset && (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                Your Pod hasn&apos;t sent any encrypted messages or answers yet, so nothing gets lost. This device
                makes a new key; the others then tap &ldquo;Ask … to unlock&rdquo; and you share it with them.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="self-start"
                disabled={reset.isPending}
                onClick={() => reset.mutate()}
                data-testid="reset-pod-key"
              >
                {reset.isPending ? "Setting up…" : "Start a new Pod key on this device"}
              </Button>
              {reset.error && <p className="text-sm text-danger">{reset.error.message}</p>}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function RecoveryCodeForm({ podId, publicKey }: { podId: string; publicKey: string }) {
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-3 flex flex-col gap-3"
      onSubmit={async (e) => {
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
      }}
    >
      <Label htmlFor="recovery-code">Recovery code (or your invite link)</Label>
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
  );
}
