"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useCreatePod } from "@/lib/hooks/queries";
import type { PodStructure } from "@/lib/schemas/common";

const OPTIONS: { value: PodStructure; label: string; description: string }[] = [
  { value: "couple", label: "Couple", description: "Just the two of you." },
  { value: "trio", label: "Trio", description: "Three of you, one Pod." },
  { value: "custom", label: "Custom", description: "A family or friend group, up to 6 of you." },
];

export function StepStructure({ onDone }: { onDone: () => void }) {
  const [selected, setSelected] = useState<PodStructure | null>(null);
  const [error, setError] = useState<string | null>(null);
  const createPod = useCreatePod();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    createPod.mutate(
      { structure: selected },
      { onSuccess: onDone, onError: (err) => setError(err.message) }
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-fg">What&apos;s your shape?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Everyone in the Pod keeps the streak going together. You can invite more people later from Settings.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setSelected(opt.value)}
            className={cn(
              "rounded-xl border p-4 text-left transition-colors",
              selected === opt.value
                ? "border-primary bg-accent/30"
                : "border-border bg-surface hover:bg-muted"
            )}
          >
            <div className="font-serif font-semibold text-fg">{opt.label}</div>
            <div className="mt-1 text-xs text-muted-foreground">{opt.description}</div>
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <Button type="submit" disabled={!selected || createPod.isPending}>
        {createPod.isPending ? "Creating your Pod…" : "Continue"}
      </Button>
    </form>
  );
}
