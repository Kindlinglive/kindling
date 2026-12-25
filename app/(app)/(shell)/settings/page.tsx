"use client";

import { useState } from "react";
import { useProfile, useUpdateProfile, useDashboard, useUpdatePod } from "@/lib/hooks/queries";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/dashboard/theme-toggle";
import { DissolvePodDialog } from "@/components/dashboard/dissolve-pod-dialog";
import type { Profile } from "@/lib/schemas/profile";
import { RecoveryCodeCard } from "@/components/pod-key/recovery-code-card";
import { InviteMemberCard } from "@/components/settings/invite-member-card";
import { podMaxMembers } from "@/lib/pod";

/**
 * Local form state is initialized once from the loaded profile (lazy
 * useState initializer) rather than synced in an effect -- the parent only
 * mounts this once profileQuery.data exists, so there's no async gap to
 * bridge with setState-in-effect.
 */
function ProfileForm({ profile }: { profile: Profile }) {
  const updateProfile = useUpdateProfile();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [pronouns, setPronouns] = useState(profile.pronouns ?? "");

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        updateProfile.mutate({ displayName, pronouns: pronouns || null });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="displayName">Display name</Label>
        <Input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pronouns">Pronouns</Label>
        <Input id="pronouns" value={pronouns} onChange={(e) => setPronouns(e.target.value)} />
      </div>
      <Button type="submit" size="sm" className="self-start" disabled={updateProfile.isPending}>
        {updateProfile.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

function AnniversaryForm({ initialDate }: { initialDate: string | null }) {
  const updatePod = useUpdatePod();
  const [anniversary, setAnniversary] = useState(initialDate ?? "");

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        updatePod.mutate({ anniversaryDate: anniversary || null });
      }}
    >
      <Input type="date" value={anniversary} onChange={(e) => setAnniversary(e.target.value)} />
      <Button type="submit" size="sm" className="self-start" disabled={updatePod.isPending}>
        {updatePod.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const profileQuery = useProfile();
  const dashboardQuery = useDashboard();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl font-semibold text-fg">Settings</h1>

      {profileQuery.data && (
        <Card>
          <CardHeader>
            <CardTitle>Your profile</CardTitle>
          </CardHeader>
          <ProfileForm profile={profileQuery.data} />
        </Card>
      )}

      {dashboardQuery.data && (
        <Card>
          <CardHeader>
            <CardTitle>Anniversary</CardTitle>
          </CardHeader>
          <AnniversaryForm initialDate={dashboardQuery.data.pod.anniversaryDate} />
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <ThemeToggle />
      </Card>

      {dashboardQuery.data && (
        <Card>
          <CardHeader>
            <CardTitle>Pod members</CardTitle>
          </CardHeader>
          <ul className="flex flex-col gap-2">
            {dashboardQuery.data.members.map((m) => (
              <li key={m.userId} className="text-sm text-fg">
                {m.displayName}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {dashboardQuery.data && (
        <RecoveryCodeCard podId={dashboardQuery.data.pod.id} publicKey={dashboardQuery.data.podPublicKey} />
      )}

      {dashboardQuery.data &&
        dashboardQuery.data.members.length < podMaxMembers(dashboardQuery.data.pod.structure) && (
          <InviteMemberCard
            podId={dashboardQuery.data.pod.id}
            podPublicKey={dashboardQuery.data.podPublicKey}
            openSeats={podMaxMembers(dashboardQuery.data.pod.structure) - dashboardQuery.data.members.length}
          />
        )}

      {dashboardQuery.data && (
        <Card className="border-danger/40">
          <CardHeader>
            <CardTitle>Danger zone</CardTitle>
          </CardHeader>
          <p className="mb-4 text-sm text-muted-foreground">
            Permanently and irreversibly delete this Pod and everything in it.
          </p>
          <DissolvePodDialog podId={dashboardQuery.data.pod.id} />
        </Card>
      )}
    </div>
  );
}
