"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "@/components/dashboard/nav-items";
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";
import { KeyRequestBanner } from "@/components/pod-key/key-request-banner";
import { PresenceProvider } from "@/lib/hooks/presence";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <PresenceProvider>
    <div className="min-h-screen bg-bg md:flex">
      {/* Desktop sidebar -- a completely separate layout from the mobile bar, not a shared fixed-width shell */}
      <aside className="hidden w-60 shrink-0 border-r border-border bg-surface p-6 md:flex md:flex-col">
        <Link href="/dashboard" className="mb-8 font-serif text-xl font-semibold text-fg">
          Kindling
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <SidebarLink key={item.href} item={item} active={pathname === item.href} />
          ))}
        </nav>
        <button
          onClick={signOut}
          className="mt-auto flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </aside>

      <div className="flex-1">
        <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 md:pb-6">
          <KeyRequestBanner />
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar -- hidden entirely at desktop widths */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface md:hidden">
        {NAV_ITEMS.map((item) => (
          <BottomTabLink key={item.href} item={item} active={pathname === item.href} />
        ))}
      </nav>
    </div>
    </PresenceProvider>
  );
}

type NavItem = (typeof NAV_ITEMS)[number];

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium",
        active ? "bg-primary/10 text-primary" : "text-fg hover:bg-muted"
      )}
    >
      <Icon className="h-5 w-5" />
      {item.label}
      {item.comingSoon && (
        <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
          soon
        </span>
      )}
    </Link>
  );
}

function BottomTabLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex flex-1 flex-col items-center gap-1 py-2.5 text-xs",
        active ? "text-primary" : "text-muted-foreground"
      )}
    >
      <Icon className="h-5 w-5" />
      {item.label}
    </Link>
  );
}
