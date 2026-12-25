"use client";

import { useMemo, useState } from "react";
import { Dices, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLibrary, useSwapExpedition } from "@/lib/hooks/explore";
import { PILLAR_LABELS, pillarSchema, type Expedition, type SessionView } from "@/lib/schemas/explore";
import { cn } from "@/lib/utils";

const TYPE_LABELS: Record<Expedition["type"], string> = {
  prompt: "Prompt",
  quiz: "Guess my answer",
  debate: "Turn by turn",
  skill_challenge: "Do it together",
};

export function ExpeditionLibrary({ today }: { today: SessionView | null }) {
  const library = useLibrary();
  const swap = useSwapExpedition();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Expedition | null>(null);
  const [rolling, setRolling] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = library.data?.expeditions ?? [];
    if (!q) return all;
    return all.filter((e) =>
      [e.title, e.summary, PILLAR_LABELS[e.pillar], TYPE_LABELS[e.type]].some((s) => s.toLowerCase().includes(q))
    );
  }, [library.data, query]);

  const canSwap =
    !!today && today.session.state === "pending" && today.contributedUserIds.length === 0;

  const roll = () => {
    const pool = filtered.filter((e) => e.id !== today?.expedition.id);
    if (!pool.length) return;
    setRolling(true);
    setTimeout(() => setRolling(false), 600);
    setPicked(pool[Math.floor(Math.random() * pool.length)]);
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="library-heading">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="library-heading" className="font-serif text-xl font-semibold text-fg">
            Library
          </h2>
          <p className="text-sm text-muted-foreground">Twenty small adventures across four pillars.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={roll} data-testid="randomize-dice">
          <Dices className={cn("h-4 w-4", rolling && "motion-safe:animate-spin")} />
          Randomize
        </Button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search expeditions"
          aria-label="Search expeditions"
          className="pl-9"
        />
      </div>

      {picked && (
        <Card data-testid="picked-expedition" className="border-primary/40">
          <p className="text-xs font-medium text-muted-foreground">
            {PILLAR_LABELS[picked.pillar]} · {TYPE_LABELS[picked.type]}
          </p>
          <h3 className="mt-1 font-serif text-lg font-semibold text-fg">{picked.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{picked.summary}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {today && picked.id !== today.expedition.id && (
              <Button
                type="button"
                size="sm"
                disabled={!canSwap || swap.isPending}
                onClick={() =>
                  swap.mutate(
                    { sessionId: today.session.id, expeditionId: picked.id },
                    { onSuccess: () => setPicked(null) }
                  )
                }
              >
                {swap.isPending ? "Swapping…" : "Make this today's Expedition"}
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => setPicked(null)}>
              Close
            </Button>
          </div>
          {today && !canSwap && (
            <p className="mt-2 text-xs text-muted-foreground">
              Today&apos;s Expedition has already started, so it can&apos;t be swapped. Try this one another day.
            </p>
          )}
          {swap.error && <p className="mt-2 text-xs text-danger">{swap.error.message}</p>}
        </Card>
      )}

      {library.isLoading && <p className="text-sm text-muted-foreground">Loading the library…</p>}
      {library.isError && <p className="text-sm text-danger">Couldn&apos;t load the library.</p>}

      {pillarSchema.options.map((pillar) => {
        const items = filtered.filter((e) => e.pillar === pillar);
        if (!items.length) return null;
        return (
          <div key={pillar} data-testid={`carousel-${pillar}`}>
            <h3 className="mb-2 text-sm font-semibold text-fg">{PILLAR_LABELS[pillar]}</h3>
            <ul className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
              {items.map((e) => (
                <li key={e.id} className="w-56 shrink-0 snap-start">
                  <button
                    type="button"
                    onClick={() => setPicked(e)}
                    className={cn(
                      "flex h-full w-full flex-col rounded-2xl border bg-surface p-4 text-left transition-colors hover:bg-muted",
                      today?.expedition.id === e.id ? "border-primary" : "border-border"
                    )}
                  >
                    <span className="text-xs text-muted-foreground">{TYPE_LABELS[e.type]}</span>
                    <span className="mt-1 font-medium text-fg">{e.title}</span>
                    <span className="mt-1 line-clamp-3 text-xs text-muted-foreground">{e.summary}</span>
                    {today?.expedition.id === e.id && (
                      <span className="mt-2 text-xs font-medium text-primary">Today&apos;s pick</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {!library.isLoading && filtered.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing matches “{query}”.</p>
      )}
    </section>
  );
}
