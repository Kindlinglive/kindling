"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboard, useProfile } from "@/lib/hooks/queries";
import { usePodKey } from "@/lib/pod-key";
import { useApproveKeyRequest, useDeclineKeyRequest, useKeyRequests } from "@/lib/hooks/key-requests";
import { deviceVerificationCode } from "@/lib/e2ee";
import type { KeyRequest } from "@/lib/schemas/pod-key";

/**
 * Shown on every app page of a device that HAS the Pod key, whenever another
 * device in the Pod is waiting for it. One tap seals the key to that device.
 */
export function KeyRequestBanner() {
  const dashboard = useDashboard();
  const profile = useProfile();
  const pod = dashboard.data;
  const key = usePodKey(pod?.pod.id, pod?.podPublicKey);
  const hasKey = key.status === "ready";
  const requests = useKeyRequests({ enabled: hasKey });

  if (!pod || !hasKey) return null;
  const pending = (requests.data?.requests ?? []).filter((r) => !r.sealedKey);
  if (!pending.length) return null;

  return (
    <div className="mb-4 flex flex-col gap-3">
      {pending.map((r) => {
        const name =
          r.requesterId === profile.data?.id
            ? "Your other device"
            : (pod.members.find((m) => m.userId === r.requesterId)?.displayName ?? "Someone in your Pod");
        return <RequestRow key={r.id} request={r} name={name} podPrivateKey={key.privateKey} />;
      })}
    </div>
  );
}

function RequestRow({ request, name, podPrivateKey }: { request: KeyRequest; name: string; podPrivateKey: string }) {
  const approve = useApproveKeyRequest(podPrivateKey);
  const decline = useDeclineKeyRequest();
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void deviceVerificationCode(request.devicePublicKey).then((c) => !cancelled && setCode(c));
    return () => {
      cancelled = true;
    };
  }, [request.devicePublicKey]);

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-4 sm:flex-row sm:items-center"
      data-testid="key-request-banner"
    >
      <KeyRound className="hidden h-6 w-6 shrink-0 text-primary sm:block" />
      <div className="flex-1 text-sm text-fg">
        <p className="font-medium">{name} needs the Pod key to open Chat and Expeditions.</p>
        <p className="text-muted-foreground">
          Their screen should show <span className="font-mono font-semibold text-fg">{code ?? "…"}</span>. If it
          doesn&apos;t, decline.
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => approve.mutate(request)} disabled={approve.isPending}>
          {approve.isPending ? "Sharing…" : "Share key"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => decline.mutate(request.id)} disabled={decline.isPending}>
          Decline
        </Button>
      </div>
    </div>
  );
}
