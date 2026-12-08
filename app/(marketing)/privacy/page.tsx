import type { Metadata } from "next";
import Link from "next/link";
import { MarketingNav } from "@/components/marketing/marketing-nav";

export const metadata: Metadata = {
  title: "Privacy — Kindling",
};

// DRAFT, pending legal review. Every factual claim below must stay true of the
// backend as actually configured -- see "Backup retention" in
// /docs/decisions.md before editing the "When you dissolve a Pod" section, and
// before changing kindling-production's Supabase plan tier.
export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-bg">
      <MarketingNav />

      <main className="mx-auto w-full max-w-2xl px-4 py-12 text-fg sm:px-6">
        <p className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
          Draft — this policy hasn&apos;t had a legal review yet.
        </p>

        <h1 className="mt-6 font-serif text-3xl font-semibold">Privacy</h1>

        <section className="mt-8 space-y-3 text-muted-foreground">
          <h2 className="font-serif text-xl font-semibold text-fg">What we store</h2>
          <p>
            Your account (email, sign-in provider), your profile (display name, avatar, timezone),
            and your Pod: who is in it, its structure, your anniversary, and streak data. Pod
            encryption keys are made on your device. Only the public half is sent to us. The
            private half lives in your browser and in the invite link&apos;s fragment, which
            browsers never send to a server.
          </p>
        </section>

        <section className="mt-8 space-y-3 text-muted-foreground">
          <h2 className="font-serif text-xl font-semibold text-fg">When you dissolve a Pod</h2>
          <p>
            Dissolving a Pod deletes it right away from our live database, along with its members,
            invites, streaks and keys, for every member. You can&apos;t undo it and we can&apos;t
            restore it.
          </p>
          <p>
            We don&apos;t run backups or point-in-time recovery for Kindling&apos;s database, so we
            hold no copy we could restore a dissolved Pod from. Our database host (Supabase) may
            keep its own infrastructure-level copies for disaster recovery, and our hosts keep
            request logs for a short time. Neither we nor you can access those, and they expire on
            the host&apos;s schedule.
          </p>
        </section>

        <section className="mt-8 space-y-3 text-muted-foreground">
          <h2 className="font-serif text-xl font-semibold text-fg">Who processes your data</h2>
          <p>
            Supabase (database, sign-in, file storage) and Vercel (web hosting). If you sign in
            with Google or Apple, that provider confirms who you are and shares your email with us.
          </p>
        </section>

        <p className="mt-12 text-sm text-muted-foreground">
          <Link href="/" className="underline">
            Back to Kindling
          </Link>
        </p>
      </main>
    </div>
  );
}
