"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { useDashboard, useProfile } from "@/lib/hooks/queries";

export type PresenceState = "online" | "away";

/** userId -> state, for members with Kindling open right now. Absent = offline. */
type PresenceMap = Record<string, PresenceState>;

const PresenceContext = createContext<PresenceMap>({});

/**
 * Joins the private Realtime channel "pod-presence:{podId}" while the app is
 * open. Realtime only lets members of that Pod join (policies in migration
 * 0011), and presence isn't stored anywhere: closing the app ends it.
 * "away" = Kindling is open but in a background tab or minimised.
 */
export function PresenceProvider({ children }: { children: React.ReactNode }) {
  const { data: dashboard } = useDashboard();
  const { data: profile } = useProfile();
  const podId = dashboard?.pod.id;
  const userId = profile?.id;
  const [online, setOnline] = useState<PresenceMap>({});

  useEffect(() => {
    if (!podId || !userId) return;
    const supabase = createClient();
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    const myState = (): PresenceState => (document.visibilityState === "visible" ? "online" : "away");

    const start = async () => {
      // Private channels authorise with the user's JWT.
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase.channel(`pod-presence:${podId}`, {
        config: { private: true, presence: { key: userId } },
      });
      channel
        .on("presence", { event: "sync" }, () => {
          if (!channel) return;
          const state = channel.presenceState<{ state: PresenceState }>();
          const next: PresenceMap = {};
          for (const [key, metas] of Object.entries(state)) {
            // Several tabs: online wins over away.
            next[key] = metas.some((m) => m.state === "online") ? "online" : "away";
          }
          setOnline(next);
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void channel?.track({ state: myState() });
        });
    };
    void start();

    const onVisibility = () => void channel?.track({ state: myState() });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (channel) void supabase.removeChannel(channel);
      setOnline({});
    };
  }, [podId, userId]);

  return <PresenceContext.Provider value={online}>{children}</PresenceContext.Provider>;
}

export function usePodPresence(): PresenceMap {
  return useContext(PresenceContext);
}
