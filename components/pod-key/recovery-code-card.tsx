"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { usePodKey } from "@/lib/pod-key";
import { encodeRecoveryCode } from "@/lib/e2ee";
import { RestoreKeyCard } from "@/components/pod-key/restore-key-card";

/**
 * Settings → "Your Pod key". The recovery code IS the Pod private key in a
 * typeable form: anyone holding it can read the Pod's messages. So it stays
 * hidden behind an explicit warning and is never sent anywhere.
 */
export function RecoveryCodeCard({ podId, publicKey }: { podId: string; publicKey: string | null }) {
  const key = usePodKey(podId, publicKey);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (key.status === "checking" || key.status === "unpublished" || publicKey === null) return null;
  if (key.status === "missing" || key.status === "mismatch") {
    return <RestoreKeyCard podId={podId} publicKey={publicKey} reason={key.status} />;
  }

  return (
    <Card data-testid="recovery-code-card">
      <CardHeader>
        <CardTitle>Your Pod key</CardTitle>
        <ShieldCheck className="h-5 w-5 text-primary" />
      </CardHeader>
      <p className="text-sm text-muted-foreground">
        Chat, voice notes, doodles and Expedition answers are end-to-end encrypted. Kindling&apos;s servers
        can&apos;t read them, so we can&apos;t recover them for you either. To use Kindling on another phone or
        browser, enter this recovery code there.
      </p>

      {code ? (
        <div className="mt-4 flex flex-col gap-3">
          <p
            data-testid="recovery-code"
            className="select-all break-words rounded-xl border border-border bg-muted p-3 font-mono text-sm leading-relaxed tracking-wide text-fg"
          >
            {code}
          </p>
          <p className="text-xs text-danger">
            Anyone with this code can read your Pod. Keep it somewhere private, like a password manager.
            Don&apos;t screenshot it into a shared album.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(code);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied!" : "Copy"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCode(null)}>
              Hide
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-4 self-start"
          onClick={async () => setCode(await encodeRecoveryCode(key.privateKey))}
        >
          Show recovery code
        </Button>
      )}
    </Card>
  );
}
