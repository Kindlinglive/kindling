import { handleSchedule } from "@vercel/schedules";

/**
 * Daily keep-alive for the Supabase Free plan, which pauses a project after
 * about a week without activity. Runs as a private Vercel Schedule (see
 * vercel.json): only Vercel's scheduler can invoke it, there's no public URL
 * to abuse. Each target gets one tiny PostgREST read with the public anon key,
 * which runs a real query (RLS returns no rows to anon) and counts as activity.
 *
 * Targets: this deployment's own project, plus staging when
 * KEEPALIVE_STAGING_SUPABASE_URL / _ANON_KEY are set (production only).
 */
const targets = [
  {
    name: "self",
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
  {
    name: "staging",
    url: process.env.KEEPALIVE_STAGING_SUPABASE_URL,
    key: process.env.KEEPALIVE_STAGING_SUPABASE_ANON_KEY,
  },
].filter((t): t is { name: string; url: string; key: string } => Boolean(t.url && t.key));

export const POST = handleSchedule(async (metadata) => {
  const results = await Promise.all(
    targets.map(async (t) => {
      try {
        const res = await fetch(`${t.url}/rest/v1/micro_expeditions?select=id&limit=1`, {
          headers: { apikey: t.key, Authorization: `Bearer ${t.key}` },
          cache: "no-store",
          signal: AbortSignal.timeout(20_000),
        });
        return { name: t.name, ok: res.ok, status: res.status };
      } catch (error) {
        return { name: t.name, ok: false, status: String(error) };
      }
    })
  );

  console.log(
    `keepalive ${metadata.executionId}: ${results.map((r) => `${r.name}=${r.status}`).join(" ")}`
  );
  // Thrown errors show up as failed runs in the schedule's execution history.
  if (results.some((r) => !r.ok)) throw new Error("Supabase keep-alive ping failed");
});
