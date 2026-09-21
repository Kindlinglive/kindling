"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDashboard } from "@/lib/hooks/queries";
import { PartnerPresence } from "@/components/dashboard/partner-presence";
import { StreakCard } from "@/components/dashboard/streak-card";

export default function DashboardPage() {
  const router = useRouter();
  const { data, isLoading, isError } = useDashboard();

  useEffect(() => {
    if (!isLoading && data === null) router.replace("/onboarding");
  }, [isLoading, data, router]);

  if (isLoading) return <p className="text-muted-foreground">Loading your Pod…</p>;
  if (isError) return <p className="text-danger">Couldn&apos;t load your dashboard.</p>;
  if (!data) return null;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl font-semibold text-fg">Welcome back</h1>
      <StreakCard streak={data.streak} />
      <PartnerPresence partners={data.members} />
    </div>
  );
}
