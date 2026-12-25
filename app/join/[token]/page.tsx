"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiClient, ApiRequestError } from "@/lib/api-client";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { storeLocalPodPrivateKey } from "@/lib/crypto";

const INVITE_KEY_PREFIX = "kindling-invite-key:";
import { useAcceptInvite, useProfile } from "@/lib/hooks/queries";
import { StepProfile } from "@/components/onboarding/step-profile";

const previewSchema = z.object({
  podStructure: z.string(),
  inviterDisplayName: z.string(),
  expiresAt: z.string(),
  isExpired: z.boolean(),
  isAccepted: z.boolean(),
});

export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const [isSignedIn, setIsSignedIn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const acceptInvite = useAcceptInvite();
  // pod_members.user_id has a foreign key to profiles.id, so a brand-new
  // partner who followed this link before ever visiting onboarding must get
  // a profile row before accept_pod_invite can succeed -- see
  // /docs/decisions.md.
  // Only once we know they're signed in: an anonymous invitee's 401 would
  // otherwise trigger the global redirect to /sign-in and lose the invite.
  // Found running the e2e suite against hosted staging (2026-12-08).
  const profileQuery = useProfile({ enabled: isSignedIn === true });

  const previewQuery = useQuery({
    queryKey: ["invite-preview", token],
    queryFn: () => apiClient.get(`/api/onboarding/join/${token}`, previewSchema),
    retry: false,
  });

  // The Pod key rides in the URL fragment (#k=...), which never reaches a
  // server. An invitee without an account detours through /sign-up and comes
  // back to /join/{token} WITHOUT the fragment, so keep it in this tab's
  // sessionStorage the moment we see it, and take it out of the address bar.
  // Found by the Phase 2 Trio e2e test (2026-12-09).
  useEffect(() => {
    const match = window.location.hash.match(/k=([^&]+)/);
    if (!match) return;
    window.sessionStorage.setItem(`${INVITE_KEY_PREFIX}${token}`, decodeURIComponent(match[1]));
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [token]);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setIsSignedIn(!!data.user));
  }, []);

  const onAccept = async () => {
    setError(null);
    try {
      const pod = await acceptInvite.mutateAsync(token);
      const stashKey = `${INVITE_KEY_PREFIX}${token}`;
      const fromHash = window.location.hash.match(/k=([^&]+)/);
      const privateKey = fromHash ? decodeURIComponent(fromHash[1]) : window.sessionStorage.getItem(stashKey);
      if (privateKey) storeLocalPodPrivateKey(pod.pod.id, privateKey);
      window.sessionStorage.removeItem(stashKey);
      // Route through onboarding rather than straight to the Dashboard: a
      // brand-new partner who joined via invite link before ever visiting
      // onboarding has no profile row yet. resolveOnboardingStep sends them
      // to step 1 to create one, then straight past steps 2/3 (they're
      // already a member) to step 4 or "done".
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Couldn't join that Pod.");
    }
  };

  if (previewQuery.isLoading || isSignedIn === null || (isSignedIn && profileQuery.isLoading)) {
    return <Centered>Loading…</Centered>;
  }

  if (previewQuery.isError || !previewQuery.data) {
    return <Centered>This invite link doesn&apos;t look right.</Centered>;
  }

  const preview = previewQuery.data;

  if (preview.isExpired) return <Centered>This invite has expired.</Centered>;
  if (preview.isAccepted) return <Centered>This invite has already been used.</Centered>;

  return (
    <Centered>
      <h1 className="font-serif text-2xl font-semibold text-fg">
        Join {preview.inviterDisplayName}&apos;s Pod
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        You&apos;ve been invited to a private {preview.podStructure} Pod on Kindling.
      </p>

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      <div className="mt-6 w-full">
        {isSignedIn ? (
          profileQuery.data ? (
            <Button onClick={onAccept} disabled={acceptInvite.isPending}>
              {acceptInvite.isPending ? "Joining…" : "Accept & join"}
            </Button>
          ) : (
            <div className="text-left">
              <p className="mb-4 text-center text-sm text-muted-foreground">
                First, tell {preview.inviterDisplayName} a bit about you.
              </p>
              <StepProfile onDone={() => profileQuery.refetch()} />
            </div>
          )
        ) : (
          <div className="flex flex-col gap-2">
            <Button asChild>
              <Link href={`/sign-up?next=/join/${token}`}>Create an account to join</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/sign-in?next=/join/${token}`}>I already have an account</Link>
            </Button>
          </div>
        )}
      </div>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center px-4 text-center">
      {children}
    </div>
  );
}
