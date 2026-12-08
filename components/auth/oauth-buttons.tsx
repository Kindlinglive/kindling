"use client";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-next";

/** `next` (e.g. an invite's /join/[token]) is carried through the provider round trip. */
export function OAuthButtons({ next }: { next?: string | null }) {
  const supabase = createClient();

  const signInWith = async (provider: "google" | "apple") => {
    const target = safeNextPath(next, "/dashboard");
    await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`,
      },
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" type="button" onClick={() => signInWith("google")}>
        Continue with Google
      </Button>
      <Button variant="outline" type="button" onClick={() => signInWith("apple")}>
        Continue with Apple
      </Button>
    </div>
  );
}
