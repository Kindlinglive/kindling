/** Normalized (0..1) peak amplitudes of `buckets` equal slices of the signal. */
export function peaksFromSamples(samples: Float32Array, buckets = 48): number[] {
  if (samples.length === 0) return new Array(buckets).fill(0);
  const size = Math.max(1, Math.floor(samples.length / buckets));
  const raw: number[] = [];
  for (let b = 0; b < buckets; b++) {
    let max = 0;
    const end = Math.min(samples.length, (b + 1) * size);
    for (let i = b * size; i < end; i++) {
      const v = Math.abs(samples[i]);
      if (v > max) max = v;
    }
    raw.push(max);
  }
  const top = Math.max(...raw, 1e-6);
  // Square-root scaling keeps quiet speech visible next to loud syllables.
  return raw.map((v) => Math.round(Math.sqrt(v / top) * 100) / 100);
}

/** Decodes recorded audio to get its waveform; falls back to a gentle flat line. */
export async function computePeaks(audio: Blob, buckets = 48): Promise<number[]> {
  try {
    const Ctx: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    try {
      const buffer = await ctx.decodeAudioData(await audio.arrayBuffer());
      return peaksFromSamples(buffer.getChannelData(0), buckets);
    } finally {
      void ctx.close();
    }
  } catch {
    return new Array(buckets).fill(0.3);
  }
}

export function pickRecordingMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  if (typeof MediaRecorder === "undefined") return "";
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
