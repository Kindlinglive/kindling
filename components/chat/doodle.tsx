"use client";

import { useRef, useState } from "react";
import { Eraser, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Doodle } from "@/lib/schemas/chat";
import { cn } from "@/lib/utils";

const COLORS = ["#2a2420", "#ff6b35", "#ffd166", "#6b8e6b", "#4f7cff", "#c84bd1"];
const WIDTHS = [0.008, 0.016, 0.03];
const PAD_ASPECT = 0.75;

type Stroke = Doodle["strokes"][number];

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Renders a vector doodle at any size. */
export function DoodleView({ doodle, className }: { doodle: Doodle; className?: string }) {
  return (
    <svg
      viewBox={`0 0 1000 ${1000 * doodle.aspect}`}
      className={cn("w-full rounded-xl", className)}
      style={{ background: doodle.bg }}
      role="img"
      aria-label="Doodle"
      data-testid="doodle-view"
    >
      {doodle.strokes.map((s, i) =>
        s.p.length === 1 ? (
          <circle key={i} cx={s.p[0][0] * 1000} cy={s.p[0][1] * 1000} r={(s.w * 1000) / 2} fill={s.c} />
        ) : (
          <polyline
            key={i}
            points={s.p.map(([x, y]) => `${x * 1000},${y * 1000}`).join(" ")}
            fill="none"
            stroke={s.c}
            strokeWidth={s.w * 1000}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      )}
    </svg>
  );
}

/** Sketchpad that records strokes as normalized points (not pixels). */
export function DoodlePad({
  onSend,
  onCancel,
  sending,
}: {
  onSend: (d: Doodle) => void;
  onCancel: () => void;
  sending: boolean;
}) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState(COLORS[1]);
  const [width, setWidth] = useState(WIDTHS[1]);
  const [drawing, setDrawing] = useState<Stroke | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    return [
      round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))),
      round(Math.min(PAD_ASPECT, Math.max(0, (e.clientY - r.top) / r.width))),
    ];
  };

  const live = drawing ? [...strokes, drawing] : strokes;
  const doodle: Doodle = { v: 1, aspect: PAD_ASPECT, bg: "#fffaf2", strokes: live };

  return (
    <div className="flex flex-col gap-3" data-testid="doodle-pad">
      <div className="relative touch-none select-none">
        <DoodleView doodle={doodle} className="border border-border" />
        <svg
          ref={svgRef}
          viewBox={`0 0 1000 ${1000 * PAD_ASPECT}`}
          className="absolute inset-0 h-full w-full cursor-crosshair"
          data-testid="doodle-canvas"
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture(e.pointerId);
            setDrawing({ c: color, w: width, p: [point(e)] });
          }}
          onPointerMove={(e) => {
            if (!drawing) return;
            const [x, y] = point(e);
            const [lx, ly] = drawing.p[drawing.p.length - 1];
            if (Math.hypot(x - lx, y - ly) < 0.004) return; // thin out dense points
            setDrawing({ ...drawing, p: [...drawing.p, [x, y]] });
          }}
          onPointerUp={() => {
            if (drawing) setStrokes((prev) => [...prev, drawing]);
            setDrawing(null);
          }}
          onPointerCancel={() => setDrawing(null)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
            className={cn("h-7 w-7 rounded-full border-2", color === c ? "border-fg" : "border-transparent")}
            style={{ background: c }}
          />
        ))}
        <span className="mx-1 h-6 w-px bg-border" />
        {WIDTHS.map((w) => (
          <button
            key={w}
            type="button"
            aria-label={`Brush ${w}`}
            aria-pressed={width === w}
            onClick={() => setWidth(w)}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full border",
              width === w ? "border-fg" : "border-border"
            )}
          >
            <span className="rounded-full bg-fg" style={{ width: w * 400, height: w * 400 }} />
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-border" />
        <Button type="button" size="icon" variant="ghost" aria-label="Undo" onClick={() => setStrokes((s) => s.slice(0, -1))}>
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Clear" onClick={() => setStrokes([])}>
          <Eraser className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!strokes.length || sending}
          onClick={() => onSend({ v: 1, aspect: PAD_ASPECT, bg: "#fffaf2", strokes })}
        >
          {sending ? "Sending…" : "Send doodle"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
