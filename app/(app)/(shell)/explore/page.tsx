"use client";

import { useDashboard, useProfile } from "@/lib/hooks/queries";
import { useTodaySession } from "@/lib/hooks/explore";
import { PodKeyGate } from "@/components/pod-key/pod-key-gate";
import { SessionPanel } from "@/components/explore/session-panel";
import { ExpeditionLibrary } from "@/components/explore/library";

export default function ExplorePage() {
  const dashboard = useDashboard();
  const profile = useProfile();
  const today = useTodaySession();

  if (dashboard.isLoading || profile.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!dashboard.data || !profile.data) return <p className="text-danger">Couldn&apos;t load your Pod.</p>;
  const { pod, podPublicKey, members } = dashboard.data;
  const me = profile.data.id;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-fg">Explore</h1>
        <p className="text-sm text-muted-foreground">
          One small Micro-Expedition a day. When everyone completes it, the Campfire grows.
        </p>
      </div>

      <PodKeyGate podId={pod.id} publicKey={podPublicKey}>
        {(privateKey) => (
          <>
            {today.isLoading && <p className="text-sm text-muted-foreground">Finding today&apos;s Expedition…</p>}
            {today.isError && <p className="text-sm text-danger">Couldn&apos;t load today&apos;s Expedition.</p>}
            {today.data === "incomplete" && (
              <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                Expeditions start once someone has joined your Pod.
              </p>
            )}
            {today.data && today.data !== "incomplete" && (
              <SessionPanel view={today.data} podId={pod.id} privateKey={privateKey} me={me} members={members} />
            )}
          </>
        )}
      </PodKeyGate>

      <ExpeditionLibrary today={today.data && today.data !== "incomplete" ? today.data : null} />
    </div>
  );
}
