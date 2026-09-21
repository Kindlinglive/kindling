"use client";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function OAuthButtons() {
  const supabase = createClient();

  const signInWith = async (provider: "google" | "apple") => {
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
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
