"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDashboard, useProfile } from "@/lib/hooks/queries";
import { PartnerPresence } from "@/components/dashboard/partner-presence";
import { StreakCard } from "@/components/dashboard/streak-card";
import { ChatNudgeCard, TodayExpeditionCard } from "@/components/dashboard/today-cards";

export default function DashboardPage() {
  const router = useRouter();
  const { data, isLoading, isError } = useDashboard();
  const { data: profile } = useProfile();

  useEffect(() => {
    if (!isLoading && data === null) router.replace("/onboarding");
  }, [isLoading, data, router]);

  if (isLoading) return <p className="text-muted-foreground">Loading your Pod…</p>;
  if (isError) return <p className="text-danger">Couldn&apos;t load your dashboard.</p>;
  if (!data) return null;

  // "Your people" is who you're connected to -- exclude yourself, so a Couple
  // Pod shows your one partner instead of mirroring your own presence back.
  const partners = data.members.filter((m) => m.userId !== profile?.id);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl font-semibold text-fg">Welcome back</h1>
      <StreakCard
        streak={data.streak}
        todayKeys={data.todayKeys}
        members={data.members}
        currentUserId={profile?.id}
      />
      {data.members.length >= 2 && <TodayExpeditionCard me={profile?.id} />}
      <ChatNudgeCard data={data} />
      <PartnerPresence partners={partners} />
    </div>
  );
}
