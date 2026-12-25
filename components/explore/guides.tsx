"use client";

import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/audio";

/** A start/pause countdown. `children(elapsedMs, running)` can draw a guide in sync with it. */
export function StepTimer({
  seconds,
  children,
}: {
  seconds: number;
  children?: (elapsedMs: number, running: boolean) => React.ReactNode;
}) {
  const total = seconds * 1000;
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now() - elapsed;
    const t = setInterval(() => {
      const e = Date.now() - startedAt;
      if (e >= total) {
        setElapsed(total);
        setRunning(false);
      } else {
        setElapsed(e);
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, total]);

  const left = Math.max(0, total - elapsed);
  const done = elapsed >= total;
  const pct = elapsed / total;

  return (
    <div className="flex flex-col items-center gap-4" data-testid="step-timer">
      {children?.(elapsed, running)}
      <div className="relative h-24 w-24">
        <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90">
          <circle cx="18" cy="18" r="16" fill="none" className="stroke-muted" strokeWidth="3" />
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="none"
            className="stroke-primary transition-[stroke-dashoffset] duration-100"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={100.5}
            strokeDashoffset={100.5 * (1 - pct)}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-lg font-semibold text-fg">
          {done ? "Done" : formatDuration(left)}
        </span>
      </div>
      <div className="flex gap-2">
        {!done && (
          <Button type="button" size="sm" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "Pause" : elapsed > 0 ? "Resume" : "Start"}
          </Button>
        )}
        {elapsed > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setRunning(false);
              setElapsed(0);
            }}
          >
            <RotateCcw className="h-4 w-4" /> Restart
          </Button>
        )}
      </div>
    </div>
  );
}

const PHASES = ["Breathe in", "Hold", "Breathe out", "Hold"] as const;
const PHASE_MS = 4000;

/**
 * Box breathing: a dot travels the square's edges, 4 s per side. The square
 * grows on the in-breath and shrinks on the out-breath.
 */
export function BoxBreathing({ elapsedMs, running }: { elapsedMs: number; running: boolean }) {
  const inBox = elapsedMs % (PHASE_MS * 4);
  const phase = Math.floor(inBox / PHASE_MS);
  const t = (inBox % PHASE_MS) / PHASE_MS; // 0..1 along the current side
  const count = 4 - Math.floor(t * 4);
  const box = Math.floor(elapsedMs / (PHASE_MS * 4)) + 1;

  // Corners: bottom-left -> top-left (in) -> top-right (hold) -> bottom-right (out) -> bottom-left (hold).
  const corners: [number, number][] = [
    [10, 90],
    [10, 10],
    [90, 10],
    [90, 90],
    [10, 90],
  ];
  const [x0, y0] = corners[phase];
  const [x1, y1] = corners[phase + 1];
  const x = x0 + (x1 - x0) * t;
  const y = y0 + (y1 - y0) * t;
  const scale = phase === 0 ? 0.85 + 0.15 * t : phase === 1 ? 1 : phase === 2 ? 1 - 0.15 * t : 0.85;

  return (
    <div className="flex flex-col items-center gap-2" data-testid="box-breathing">
      <svg viewBox="0 0 100 100" className="h-48 w-48">
        <g style={{ transform: `scale(${scale})`, transformOrigin: "50px 50px", transition: "transform 100ms linear" }}>
          <rect x="10" y="10" width="80" height="80" rx="6" fill="none" className="stroke-primary/30" strokeWidth="2" />
          <circle cx={x} cy={y} r="5" className="fill-primary" style={{ filter: "drop-shadow(0 0 4px var(--color-primary))" }} />
        </g>
      </svg>
      <p className="font-serif text-2xl font-semibold text-fg">{running || elapsedMs > 0 ? PHASES[phase] : "Ready?"}</p>
      <p className="text-sm text-muted-foreground">
        {running || elapsedMs > 0 ? `${count} · box ${Math.min(box, 8)} of 8` : "Press start together"}
      </p>
    </div>
  );
}
