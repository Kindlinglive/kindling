"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { decryptBlob } from "@/lib/e2ee";
import { downloadVoiceBlob } from "@/lib/hooks/chat";
import { formatDuration } from "@/lib/audio";
import type { VoiceMeta } from "@/lib/schemas/chat";
import { cn } from "@/lib/utils";

/**
 * Glowing waveform: bars come from peaks computed on the sender's device
 * (shipped encrypted in the message), the played portion lights up in the
 * primary colour and pulses while audio is playing.
 */
export function Waveform({
  peaks,
  progress,
  playing,
  className,
}: {
  peaks: number[];
  progress: number;
  playing: boolean;
  className?: string;
}) {
  const n = Math.max(peaks.length, 1);
  const barW = 100 / n;
  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className={cn("h-8 w-full", playing && "motion-safe:animate-[wave-glow_1.6s_ease-in-out_infinite]", className)}
      aria-hidden="true"
    >
      {peaks.map((p, i) => {
        const h = Math.max(2, p * 30);
        const played = (i + 0.5) / n <= progress;
        return (
          <rect
            key={i}
            x={i * barW + barW * 0.2}
            y={16 - h / 2}
            width={barW * 0.6}
            height={h}
            rx={barW * 0.3}
            className={cn(
              "transition-[fill] duration-150",
              played ? "fill-primary" : "fill-muted-foreground/40",
              playing && played && "motion-safe:animate-pulse"
            )}
          />
        );
      })}
    </svg>
  );
}

export function VoiceNote({
  meta,
  mediaPath,
  decryptCtx,
}: {
  meta: VoiceMeta;
  mediaPath: string;
  decryptCtx: { podId: string; privateKey: string; itemId: string };
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused" | "error">("idle");
  const [progress, setProgress] = useState(0);

  useEffect(
    () => () => {
      audioRef.current?.pause();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    []
  );

  const toggle = async () => {
    if (state === "playing") {
      audioRef.current?.pause();
      setState("paused");
      return;
    }
    if (!audioRef.current) {
      setState("loading");
      try {
        const sealed = await downloadVoiceBlob(mediaPath);
        const plain = await decryptBlob({ ...decryptCtx, purpose: "chat:voice-blob" }, sealed);
        urlRef.current = URL.createObjectURL(new Blob([plain as BlobPart], { type: meta.mime || "audio/webm" }));
        const audio = new Audio(urlRef.current);
        audio.ontimeupdate = () => {
          const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : meta.durationMs / 1000;
          setProgress(Math.min(1, audio.currentTime / d));
        };
        audio.onended = () => {
          setState("paused");
          setProgress(0);
        };
        audioRef.current = audio;
      } catch {
        setState("error");
        return;
      }
    }
    try {
      await audioRef.current.play();
      setState("playing");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="flex w-60 max-w-full items-center gap-3" data-testid="voice-note">
      <button
        type="button"
        onClick={toggle}
        aria-label={state === "playing" ? "Pause voice note" : "Play voice note"}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
      >
        {state === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : state === "playing" ? (
          <Pause className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <Waveform peaks={meta.peaks} progress={progress} playing={state === "playing"} />
        <p className="text-[11px] text-muted-foreground">
          {state === "error" ? "Couldn't play this one" : formatDuration(meta.durationMs)}
        </p>
      </div>
    </div>
  );
}
