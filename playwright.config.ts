import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "3000";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`;

// Post-deploy smoke check against staging (Vercel Preview, behind Deployment
// Protection): set PLAYWRIGHT_BASE_URL + VERCEL_AUTOMATION_BYPASS_SECRET, see
// /docs/setup.md. Unset for normal local/CI runs.
const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  testDir: "./e2e",
  // The critical path spans two browser contexts end to end (sign-up through
  // dissolve); against a hosted Supabase project with real network latency and
  // serverless cold starts it takes ~40-50s, so the 30s default is too tight.
  timeout: 90_000,
  // Same reason for single assertions: one step can chain several Supabase
  // round trips (session check in proxy.ts, rate-limit RPC, the write itself).
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    ...(bypassSecret && {
      extraHTTPHeaders: {
        "x-vercel-protection-bypass": bypassSecret,
        "x-vercel-set-bypass-cookie": "true",
      },
    }),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run start",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
