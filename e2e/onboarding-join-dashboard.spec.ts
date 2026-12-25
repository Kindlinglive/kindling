import { test, expect, type Page } from "@playwright/test";

/**
 * Critical-path smoke test (§4.3, §9): sign-up -> onboarding -> one partner
 * generates an invite link -> the other joins via it -> both land on a
 * Dashboard showing each other's presence card. Two browser contexts
 * simulate the two partners so this exercises the real cross-user Pod
 * handshake, not just one account's happy path.
 *
 * Requires a Supabase project reachable at NEXT_PUBLIC_SUPABASE_URL with
 * email confirmations disabled (the local `supabase start` stack has this
 * by default -- see supabase/config.toml and /docs/setup.md). Not run as
 * part of `npm run test`; run explicitly with `npm run test:e2e` against a
 * running local Supabase stack.
 */

/**
 * Match on pathname only. A regex on the full URL also matches query strings,
 * e.g. /\/join\// passes on "/sign-up?next=/join/..." -- which hid a real
 * invite-dropping bug until this ran against hosted staging.
 */
function onPath(prefix: string) {
  return (url: URL) => url.pathname.startsWith(prefix);
}

function uniqueEmail(label: string) {
  return `kindling-e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function signUp(page: Page, email: string, password: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function fillProfileStep(page: Page, displayName: string) {
  await expect(page.getByText("Tell us about you")).toBeVisible();
  await page.getByLabel("Display name").fill(displayName);
  await page.getByRole("button", { name: "Continue" }).click();
}

test("sign-up -> onboarding -> invite -> join -> dashboards -> settings -> dissolve", async ({ browser }) => {
  const password = "correct horse battery staple";

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  try {
    // --- Partner A: sign up, create profile, create a Couple Pod ---
    const emailA = uniqueEmail("a");
    await signUp(pageA, emailA, password);
    await expect(pageA).toHaveURL(onPath("/onboarding"));
    await fillProfileStep(pageA, "Avery");

    await expect(pageA.getByText("What's your shape?")).toBeVisible();
    await pageA.getByRole("button", { name: "Couple" }).click();
    await pageA.getByRole("button", { name: "Continue" }).click();

    // --- Handshake: wait for the invite link to render, extract it ---
    await expect(pageA.getByText("Invite your partner")).toBeVisible();
    const joinUrlLocator = pageA.getByTestId("invite-link");
    await expect(joinUrlLocator).toBeVisible({ timeout: 10_000 });
    const joinUrlText = await joinUrlLocator.innerText();
    expect(joinUrlText).toContain("/join/");

    // --- Partner B: follow the invite link, create an account through it ---
    const emailB = uniqueEmail("b");
    await pageB.goto(joinUrlText);
    await expect(pageB.getByRole("link", { name: "Create an account to join" })).toBeVisible();
    await pageB.getByRole("link", { name: "Create an account to join" }).click();
    await expect(pageB).toHaveURL((url) => url.pathname === "/sign-up" && url.searchParams.has("next"));
    await pageB.getByLabel("Email").fill(emailB);
    await pageB.getByLabel("Password").fill(password);
    await pageB.getByRole("button", { name: "Create account" }).click();

    // sign-up preserves `next`, landing B back on the invite, now signed in.
    // pod_members.user_id has a foreign key to profiles.id, so the join page
    // requires a profile before showing "Accept & join" -- fill that in first.
    await expect(pageB).toHaveURL(onPath("/join/"));
    await fillProfileStep(pageB, "Sam");
    await expect(pageB.getByRole("button", { name: "Accept & join" })).toBeVisible();
    await pageB.getByRole("button", { name: "Accept & join" }).click();

    // Accepting routes through onboarding (skips straight past steps 2/3
    // since B is already a member of a full Pod).
    await expect(pageB).toHaveURL(onPath("/onboarding"));

    // --- Partner A: the handshake step polls and should now advance ---
    await expect(pageA.getByLabel("Anniversary date")).toBeVisible({ timeout: 10_000 });
    await pageA.getByLabel("Anniversary date").fill("2020-06-15");
    await pageA.getByRole("button", { name: "Go to Dashboard" }).click();
    await expect(pageA).toHaveURL(onPath("/dashboard"));

    // --- Partner B: resumes onboarding, lands on the same Dashboard ---
    await expect(pageB).toHaveURL(onPath("/dashboard"), { timeout: 10_000 });

    // --- Both dashboards show each other's presence card ---
    // (Scoped to the presence card: today's-key chips on the streak card show names too.)
    await expect(pageA.getByRole("paragraph").filter({ hasText: /^Sam$/ })).toBeVisible();
    await expect(pageB.getByRole("paragraph").filter({ hasText: /^Avery$/ })).toBeVisible();

    // --- Settings: roster shows both members, then A dissolves the Pod ---
    await pageA.goto("/settings");
    // The "Pod members" roster lists every member, including the viewer.
    await expect(pageA.getByText("Pod members")).toBeVisible();
    await expect(pageA.getByRole("listitem").filter({ hasText: /^Avery$/ })).toBeVisible();
    await expect(pageA.getByRole("listitem").filter({ hasText: /^Sam$/ })).toBeVisible();

    await pageA.getByRole("button", { name: "Dissolve Pod" }).click();
    const dialog = pageA.getByRole("dialog");
    await expect(dialog.getByText("We keep no backups we could restore it from.")).toBeVisible();
    const confirm = dialog.getByRole("button", { name: "Permanently dissolve this Pod" });
    await expect(confirm).toBeDisabled();
    await dialog.getByPlaceholder("DISSOLVE OUR POD").fill("DISSOLVE OUR POD");
    await confirm.click();
    await expect(pageA).toHaveURL((url) => url.pathname === "/");

    // --- B's Pod is gone too: the Dashboard bounces them back to onboarding ---
    await pageB.goto("/dashboard");
    await expect(pageB).toHaveURL(onPath("/onboarding"), { timeout: 10_000 });
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
