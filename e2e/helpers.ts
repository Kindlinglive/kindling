import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

export const PASSWORD = "correct horse battery staple";

/** Match on pathname only (a full-URL regex also matches query strings). */
export function onPath(prefix: string) {
  return (url: URL) => url.pathname.startsWith(prefix);
}

export function uniqueEmail(label: string) {
  return `kindling-e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export async function fillProfileStep(page: Page, displayName: string) {
  await expect(page.getByText("Tell us about you")).toBeVisible();
  await page.getByLabel("Display name").fill(displayName);
  await page.getByRole("button", { name: "Continue" }).click();
}

export async function signUp(page: Page, email: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Every member uses the same timezone so they share one local "today". */
export async function newMember(
  browser: Browser,
  options: { microphone?: boolean } = {}
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    timezoneId: "Europe/London",
    permissions: options.microphone ? ["microphone"] : [],
  });
  return { context, page: await context.newPage() };
}

/** Creator: sign up, profile, choose a structure, return the invite link. */
export async function createPod(page: Page, name: string, structure: "Couple" | "Trio"): Promise<string> {
  await signUp(page, uniqueEmail(name.toLowerCase()));
  await expect(page).toHaveURL(onPath("/onboarding"));
  await fillProfileStep(page, name);
  await expect(page.getByText("What's your shape?")).toBeVisible();
  await page.getByRole("button", { name: structure }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  return readInviteLink(page);
}

export async function readInviteLink(page: Page): Promise<string> {
  const link = page.getByTestId("invite-link");
  await expect(link).toBeVisible();
  const url = await link.innerText();
  expect(url).toContain("/join/");
  expect(url).toContain("#k=");
  return url;
}

/** Invitee: follow the link, create an account through it, accept, finish onboarding. */
export async function joinPod(page: Page, inviteUrl: string, name: string) {
  await page.goto(inviteUrl);
  await page.getByRole("link", { name: "Create an account to join" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/sign-up" && url.searchParams.has("next"));
  await page.getByLabel("Email").fill(uniqueEmail(name.toLowerCase()));
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(onPath("/join/"));
  await fillProfileStep(page, name);
  await page.getByRole("button", { name: "Accept & join" }).click();
  await expect(page).toHaveURL(onPath("/onboarding"));
  await expectDeviceHasPodKey(page);
}

export async function expectDeviceHasPodKey(page: Page) {
  const has = await page.evaluate(() =>
    Object.keys(window.localStorage).some((k) => k.startsWith("kindling-pod-privkey:"))
  );
  expect(has, "the invitee's device should hold the Pod key after joining").toBe(true);
}

/** Anniversary step (or straight to the Dashboard if someone already set it). */
export async function finishOnboarding(page: Page) {
  const anniversary = page.getByLabel("Anniversary date");
  const landed = await Promise.race([
    anniversary.waitFor({ timeout: 20_000 }).then(() => "anniversary" as const),
    page.waitForURL(onPath("/dashboard"), { timeout: 20_000 }).then(() => "dashboard" as const),
  ]);
  if (landed === "anniversary") {
    await anniversary.fill("2021-03-14");
    await page.getByRole("button", { name: "Go to Dashboard" }).click();
  }
  await expect(page).toHaveURL(onPath("/dashboard"));
}

type DashboardJson = {
  pod: { id: string };
  members: { userId: string; displayName: string }[];
  streak: { currentStreak: number };
};

export async function dashboardJson(page: Page): Promise<DashboardJson> {
  const res = await page.request.get("/api/dashboard");
  expect(res.ok()).toBe(true);
  return (await res.json()) as DashboardJson;
}

/** Pin today's Expedition to a known one so the test doesn't depend on the date's pillar. */
export async function pinTodayExpedition(page: Page, expeditionId: string) {
  const today = await page.request.get("/api/explore/today");
  expect(today.ok()).toBe(true);
  const view = (await today.json()) as { session: { id: string }; expedition: { id: string } };
  if (view.expedition.id === expeditionId) return;
  const swap = await page.request.post(`/api/explore/sessions/${view.session.id}/swap`, {
    data: { expeditionId },
  });
  expect(swap.ok()).toBe(true);
}

/** Answer today's prompt Expedition through the UI. */
export async function answerPrompt(page: Page, text: string) {
  await page.goto("/explore");
  await expect(page.getByTestId("session-panel")).toBeVisible();
  await page.getByRole("button", { name: "Let's play" }).click();
  await page.getByLabel("Your answer").fill(text);
  await page.getByRole("button", { name: "Share my answer" }).click();
  await expect(page.getByText(text)).toBeVisible();
}

export async function streakCount(page: Page) {
  await page.goto("/dashboard");
  return page.getByTestId("streak-count");
}

/**
 * Direct SQL for test setup that can't happen through the app (e.g. "the
 * Pod missed yesterday"). Opt-in: E2E_DB_TARGET=local (the CI stack) or a
 * staging project ref. Production is refused outright.
 */
const PRODUCTION_REF = "qnjxuudteihckureqbte";

export function dbTarget(): string | null {
  const t = process.env.E2E_DB_TARGET;
  if (!t) return null;
  if (t.includes(PRODUCTION_REF)) throw new Error("E2E_DB_TARGET must never point at production.");
  return t;
}

export function runSql(sql: string): Record<string, unknown>[] {
  const target = dbTarget();
  if (!target) throw new Error("E2E_DB_TARGET is not set.");
  // Via a file: SQL quoting through a Windows shell is not worth the risk.
  const dir = mkdtempSync(join(tmpdir(), "kindling-e2e-"));
  const file = join(dir, "setup.sql");
  writeFileSync(file, sql);
  try {
    const remote = target === "local" ? [] : [`--remote=${target}`, "--yes"];
    const out = execFileSync("npx", ["supabase", "db", "query", ...remote, "-f", file], {
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
      timeout: 90_000,
      encoding: "utf8",
    });
    try {
      return (JSON.parse(out) as { rows?: Record<string, unknown>[] }).rows ?? [];
    } catch {
      return [];
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
