"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateProfile } from "@/lib/hooks/queries";
import { createClient } from "@/lib/supabase/client";

export function StepProfile({ onDone }: { onDone: () => void }) {
  const [displayName, setDisplayName] = useState("");
  const [pronouns, setPronouns] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const updateProfile = useUpdateProfile();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let avatarUrl: string | undefined;
    if (avatarFile) {
      setUploading(true);
      try {
        avatarUrl = await uploadAvatar(avatarFile);
      } catch {
        setError("Couldn't upload that image. You can add one later in Settings.");
      } finally {
        setUploading(false);
      }
    }

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    updateProfile.mutate(
      {
        displayName,
        pronouns: pronouns || null,
        ...(avatarUrl ? { avatarUrl } : {}),
        timezone,
      },
      {
        onSuccess: onDone,
        onError: (err) => setError(err.message),
      }
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-fg">Tell us about you</h2>
        <p className="mt-1 text-sm text-muted-foreground">This is what your partner will see.</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="displayName">Display name</Label>
        <Input
          id="displayName"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pronouns">Pronouns (optional)</Label>
        <Input
          id="pronouns"
          placeholder="e.g. she/her"
          value={pronouns}
          onChange={(e) => setPronouns(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="avatar">Photo (optional)</Label>
        <Input
          id="avatar"
          type="file"
          accept="image/*"
          onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
        />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <Button type="submit" disabled={updateProfile.isPending || uploading}>
        {uploading ? "Uploading…" : updateProfile.isPending ? "Saving…" : "Continue"}
      </Button>
    </form>
  );
}

async function uploadAvatar(file: File): Promise<string> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `${user.id}/avatar.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true });
  if (uploadError) throw uploadError;

  // Bucket is private (§3, §7): store a long-lived signed URL rather than a
  // public one. Production should re-sign on read instead of relying on a
  // single long-lived URL -- see /docs/decisions.md.
  //
  // DO NOT COPY THIS PATTERN for pod-media or any E2EE content type (chat
  // attachments, voice notes, doodles). A 1-year signed URL is a bearer
  // credential: anyone holding it can fetch the object without auth until it
  // expires, and it outlives a Pod dissolve. For those, store only the storage
  // path and mint a short-lived signed URL per read. See also lib/crypto.ts.
  const { data, error: signError } = await supabase.storage
    .from("avatars")
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  if (signError || !data) throw signError ?? new Error("Could not sign avatar URL");

  return data.signedUrl;
}
