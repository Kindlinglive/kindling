import { cn } from "@/lib/utils";

const STEPS = ["Profile", "Structure", "Handshake", "Anniversary"];

export function Stepper({ current }: { current: number }) {
  return (
    <ol className="mb-8 flex items-center justify-center gap-2">
      {STEPS.map((label, i) => {
        const stepNum = i + 1;
        const isActive = stepNum === current;
        const isDone = stepNum < current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold",
                isActive && "bg-primary text-primary-foreground",
                isDone && "bg-success text-success-foreground",
                !isActive && !isDone && "bg-muted text-muted-foreground"
              )}
            >
              {stepNum}
            </span>
            {stepNum < STEPS.length && <span className="h-px w-6 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}
