"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-next";

const PROVIDERS = [
  { id: "google", label: "Continue with Google" },
  { id: "apple", label: "Continue with Apple" },
] as const;
type ProviderId = (typeof PROVIDERS)[number]["id"];

/**
 * Renders only the providers actually enabled on this environment's Supabase
 * project, read from Auth's public settings endpoint. A button for a disabled
 * provider dead-ends on a raw `{"msg":"Unsupported provider: provider is not
 * enabled"}` page. Enabling a provider in the dashboard makes its button
 * appear with no redeploy. Renders nothing (including the "or" divider) when
 * none are enabled.
 *
 * `next` (e.g. an invite's /join/[token]) is carried through the provider round trip.
 */
export function OAuthButtons({ next }: { next?: string | null }) {
  const [enabled, setEnabled] = useState<ProviderId[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((settings: { external?: Record<string, boolean> } | null) => {
        if (cancelled || !settings?.external) return;
        setEnabled(PROVIDERS.filter((p) => settings.external?.[p.id]).map((p) => p.id));
      })
      .catch(() => {
        // Settings unreachable: show no OAuth buttons rather than broken ones.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (enabled.length === 0) return null;

  const signInWith = async (provider: ProviderId) => {
    const target = safeNextPath(next, "/dashboard");
    await createClient().auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`,
      },
    });
  };

  return (
    <>
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or
        <div className="h-px flex-1 bg-border" />
      </div>
      <div className="flex flex-col gap-2">
        {PROVIDERS.filter((p) => enabled.includes(p.id)).map((p) => (
          <Button key={p.id} variant="outline" type="button" onClick={() => signInWith(p.id)}>
            {p.label}
          </Button>
        ))}
      </div>
    </>
  );
}
