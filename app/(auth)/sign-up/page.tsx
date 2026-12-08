"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { apiClient, ApiRequestError } from "@/lib/api-client";
import { signUpResponseSchema } from "@/lib/schemas/auth";
import { safeNextPath } from "@/lib/safe-next";
import { useHydrated } from "@/lib/use-hydrated";

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}

function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Preserves an invite link's `next=/join/[token]` through sign-up so a
  // brand-new partner lands back on the invite instead of onboarding their
  // own Pod -- see /docs/decisions.md.
  const rawNext = searchParams.get("next");
  const next = rawNext ? safeNextPath(rawNext, "/onboarding") : null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await apiClient.post("/api/auth/sign-up", signUpResponseSchema, {
        email,
        password,
        next: next ?? undefined,
      });
      if (result.sessionCreated) {
        // Email confirmations are off in this environment (local dev / tests) --
        // the user is already signed in, so skip straight to onboarding (or
        // back to the invite they signed up from, via `next`).
        // No router.refresh() here: it re-requests this auth page, which the
        // middleware redirects for signed-in users, racing the push below.
        router.push(next ?? "/onboarding");
        return;
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const signInHref = next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in";

  if (submitted) {
    return (
      <div className="text-center">
        <h1 className="font-serif text-2xl font-semibold text-fg">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a confirmation link to {email}. Once you confirm, come back and{" "}
          <Link href={signInHref} className="text-primary underline">
            sign in
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-serif text-2xl font-semibold text-fg">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">Start your Pod in a couple of minutes.</p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" disabled={submitting || !hydrated}>
          {submitting ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or
        <div className="h-px flex-1 bg-border" />
      </div>

      <OAuthButtons next={next ?? "/onboarding"} />

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={signInHref} className="text-primary underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
