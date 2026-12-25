"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProfile, useDashboard } from "@/lib/hooks/queries";
import { resolveOnboardingStep } from "@/lib/onboarding";
import { forgetLocalPodKeys } from "@/lib/crypto";
import { Stepper } from "@/components/onboarding/stepper";
import { StepProfile } from "@/components/onboarding/step-profile";
import { StepStructure } from "@/components/onboarding/step-structure";
import { StepHandshake } from "@/components/onboarding/step-handshake";
import { StepAnniversary } from "@/components/onboarding/step-anniversary";

export default function OnboardingPage() {
  const router = useRouter();
  const profileQuery = useProfile();
  const dashboardQuery = useDashboard({ refetchInterval: 4000 });

  const isLoading = profileQuery.isLoading || dashboardQuery.isLoading;
  const step = resolveOnboardingStep(profileQuery.data, dashboardQuery.data);

  useEffect(() => {
    if (step === "done") router.replace("/dashboard");
  }, [step, router]);

  // No Pod (e.g. a partner dissolved it): drop any Pod keys left on this
  // device. Only on a settled answer: a stale cached null while a refetch is
  // in flight (just after accepting an invite) must not wipe the new key.
  useEffect(() => {
    if (dashboardQuery.data === null && !dashboardQuery.isFetching) forgetLocalPodKeys();
  }, [dashboardQuery.data, dashboardQuery.isFetching]);

  if (isLoading || step === "done") {
    return <div className="p-8 text-center text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <Stepper current={typeof step === "number" ? step : 4} />

      <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
        {step === 1 && <StepProfile onDone={() => profileQuery.refetch()} />}
        {step === 2 && <StepStructure onDone={() => dashboardQuery.refetch()} />}
        {step === 3 && dashboardQuery.data && (
          <StepHandshake
            podId={dashboardQuery.data.pod.id}
            podPublicKey={dashboardQuery.data.podPublicKey}
            structure={dashboardQuery.data.pod.structure}
            memberCount={dashboardQuery.data.members.length}
            onDone={() => dashboardQuery.refetch()}
          />
        )}
        {step === 4 && <StepAnniversary onDone={() => router.replace("/dashboard")} />}
      </div>
    </div>
  );
}
