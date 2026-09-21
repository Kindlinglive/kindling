import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MarketingNav } from "@/components/marketing/marketing-nav";
import { Pillars } from "@/components/marketing/pillars";

export default function MarketingPage() {
  return (
    <div className="min-h-screen bg-bg">
      <MarketingNav />

      <section className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-16 text-center sm:px-6 sm:py-24">
        <span className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-accent-foreground">
          For couples & trios who are far apart
        </span>
        <h1 className="mt-6 font-serif text-4xl font-semibold leading-tight text-fg sm:text-6xl">
          Stay close, one small ritual a day.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
          Kindling replaces &ldquo;how was your day&rdquo; with a daily shared moment &mdash; built for
          the distance, not despite it.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/sign-up">Get started</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/sign-in">I already have an account</Link>
          </Button>
        </div>
      </section>

      <Pillars />

      <footer className="mx-auto w-full max-w-6xl border-t border-border px-4 py-8 text-center text-sm text-muted-foreground sm:px-6">
        Kindling &mdash; a private space for two (or three).
      </footer>
    </div>
  );
}
