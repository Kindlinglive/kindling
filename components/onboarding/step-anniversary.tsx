"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdatePod } from "@/lib/hooks/queries";

export function StepAnniversary({ onDone }: { onDone: () => void }) {
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const updatePod = useUpdatePod();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    updatePod.mutate(
      { anniversaryDate: date || null },
      { onSuccess: onDone, onError: (err) => setError(err.message) }
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-fg">One last thing</h2>
        <p className="mt-1 text-sm text-muted-foreground">When did your story start?</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="anniversary">Anniversary date</Label>
        <Input
          id="anniversary"
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <Button type="submit" disabled={updatePod.isPending}>
        {updatePod.isPending ? "Saving…" : "Go to Dashboard"}
      </Button>
    </form>
  );
}
