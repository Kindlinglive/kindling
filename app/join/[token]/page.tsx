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
import { useAcceptInvite } from "@/lib/hooks/queries";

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

  const previewQuery = useQuery({
    queryKey: ["invite-preview", token],
    queryFn: () => apiClient.get(`/api/onboarding/join/${token}`, previewSchema),
    retry: false,
  });

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setIsSignedIn(!!data.user));
  }, []);

  const onAccept = async () => {
    setError(null);
    try {
      const pod = await acceptInvite.mutateAsync(token);
      const hash = window.location.hash; // "#k=<base64 private key>"
      const match = hash.match(/k=([^&]+)/);
      if (match) storeLocalPodPrivateKey(pod.pod.id, decodeURIComponent(match[1]));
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

  if (previewQuery.isLoading || isSignedIn === null) {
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

      <div className="mt-6">
        {isSignedIn ? (
          <Button onClick={onAccept} disabled={acceptInvite.isPending}>
            {acceptInvite.isPending ? "Joining…" : "Accept & join"}
          </Button>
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
