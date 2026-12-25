"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHAT_LIMITS, type VoiceMeta } from "@/lib/schemas/chat";
import { computePeaks, formatDuration, pickRecordingMime } from "@/lib/audio";

/** Records up to 60 s, then hands back the audio and its waveform. */
export function VoiceRecorder({
  onRecorded,
  onCancel,
}: {
  onRecorded: (audio: Blob, meta: VoiceMeta) => void;
  onCancel: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    (async () => {
      try {
        stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setError("Kindling needs microphone access to record a voice note.");
        return;
      }
      const mime = pickRecordingMime();
      const rec = new MediaRecorder(stream.current, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
      const chunks: Blob[] = [];
      const started = Date.now();
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        clearInterval(timer);
        stream.current?.getTracks().forEach((t) => t.stop());
        if (cancelled.current) return;
        const durationMs = Math.min(Date.now() - started, CHAT_LIMITS.voiceMaxMs);
        const audio = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
        onRecorded(audio, { mime: audio.type, durationMs, peaks: await computePeaks(audio) });
      };
      rec.start(250);
      recorder.current = rec;
      timer = setInterval(() => {
        const ms = Date.now() - started;
        setElapsed(ms);
        if (ms >= CHAT_LIMITS.voiceMaxMs && rec.state === "recording") rec.stop();
      }, 200);
    })();
    return () => {
      clearInterval(timer);
      cancelled.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="flex items-center gap-3 text-sm text-danger">
        {error}
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          OK
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3" data-testid="voice-recorder">
      <span className="flex items-center gap-2 text-sm text-fg">
        <Mic className="h-4 w-4 text-danger motion-safe:animate-pulse" />
        {formatDuration(elapsed)} / {formatDuration(CHAT_LIMITS.voiceMaxMs)}
      </span>
      <Button
        type="button"
        size="sm"
        onClick={() => recorder.current?.state === "recording" && recorder.current.stop()}
        aria-label="Stop and send"
      >
        <Square className="h-3.5 w-3.5" /> Send
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label="Cancel recording"
        onClick={() => {
          cancelled.current = true;
          if (recorder.current?.state === "recording") recorder.current.stop();
          onCancel();
        }}
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
