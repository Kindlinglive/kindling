"use client";

import { useDashboard, useProfile } from "@/lib/hooks/queries";
import { PodKeyGate } from "@/components/pod-key/pod-key-gate";
import { ChatView } from "@/components/chat/chat-view";

export default function ChatPage() {
  const dashboard = useDashboard();
  const profile = useProfile();

  if (dashboard.isLoading || profile.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!dashboard.data || !profile.data) return <p className="text-danger">Couldn&apos;t load your Pod.</p>;
  const { pod, podPublicKey, members } = dashboard.data;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl font-semibold text-fg">Chat</h1>
      <PodKeyGate podId={pod.id} publicKey={podPublicKey}>
        {(privateKey) => <ChatView podId={pod.id} privateKey={privateKey} me={profile.data!.id} members={members} />}
      </PodKeyGate>
    </div>
  );
}
