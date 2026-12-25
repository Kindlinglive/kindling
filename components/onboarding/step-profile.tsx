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

    let avatarPath: string | undefined;
    if (avatarFile) {
      setUploading(true);
      try {
        avatarPath = await uploadAvatar(avatarFile);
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
        ...(avatarPath ? { avatarPath } : {}),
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
          accept="image/png,image/jpeg,image/webp,image/gif"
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

const AVATAR_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Uploads to the private avatars bucket and returns the storage path. The app
 * serves it from /api/avatars/{user} with the viewer's own session (migration
 * 0011), so no long-lived signed URL is ever created. Each upload gets a new
 * file name, which also busts browser caches.
 */
async function uploadAvatar(file: File): Promise<string> {
  const ext = AVATAR_TYPES[file.type];
  if (!ext) throw new Error("Unsupported image type");
  if (file.size > 5 * 1024 * 1024) throw new Error("Image too large");

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const path = `${user.id}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}
