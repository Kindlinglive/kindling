"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { apiClient, ApiRequestError } from "@/lib/api-client";
import { authResponseSchema } from "@/lib/schemas/auth";
import { safeNextPath } from "@/lib/safe-next";
import { useHydrated } from "@/lib/use-hydrated";

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const next = safeNextPath(searchParams.get("next"), "/dashboard");
  // Set by /auth/callback when a code exchange fails (expired or reused link).
  const [error, setError] = useState<string | null>(
    searchParams.get("error") ? "That sign-in link has expired or was already used. Try again." : null
  );
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post("/api/auth/sign-in", authResponseSchema, { email, password });
      // No router.refresh() here: it re-requests this auth page, which the
      // middleware redirects for signed-in users, racing the push below.
      router.push(next);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h1 className="font-serif text-2xl font-semibold text-fg">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to your Pod.</p>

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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-xs text-primary underline">
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" disabled={submitting || !hydrated}>
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or
        <div className="h-px flex-1 bg-border" />
      </div>

      <OAuthButtons next={next} />

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to Kindling?{" "}
        <Link href="/sign-up" className="text-primary underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
