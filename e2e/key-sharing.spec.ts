import { test, expect, type Page } from "@playwright/test";
import { createPod, finishOnboarding, joinPod, newMember } from "./helpers";

async function forgetKeyOnThisDevice(page: Page) {
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("kindling-pod-privkey:")) localStorage.removeItem(k);
  });
}

/**
 * The Phase 1 situation: a Pod where no device has a working key. One member
 * starts a new key (allowed because nothing is encrypted yet), the other taps
 * "Ask … to unlock", the first taps "Share key", and both can use Chat. The
 * server only ever relays a key sealed to the asking device.
 */
test("lost key: start a new one, then share it to the other member in one tap", async ({ browser }) => {
  test.setTimeout(180_000);
  const a = await newMember(browser);
  const b = await newMember(browser);

  try {
    const invite = await createPod(a.page, "Aisha", "Couple");
    await joinPod(b.page, invite, "MD");
    await finishOnboarding(a.page);
    await finishOnboarding(b.page);

    await forgetKeyOnThisDevice(a.page);
    await forgetKeyOnThisDevice(b.page);

    // Aisha: no key anywhere, nothing encrypted yet -> start a new one.
    await a.page.goto("/chat");
    const restoreA = a.page.getByTestId("restore-key-card");
    await expect(restoreA).toBeVisible();
    await restoreA.getByRole("button", { name: "Nobody has the key? Start a new one" }).click();
    await restoreA.getByTestId("reset-pod-key").click();
    await expect(a.page.getByLabel("Message")).toBeVisible();

    // MD: one tap to ask.
    await b.page.goto("/chat");
    await b.page.getByTestId("ask-for-key").click();
    const code = (await b.page.getByTestId("device-code").innerText()).trim();
    expect(code).toMatch(/^\d{3} \d{3}$/);

    // Aisha sees the banner with the same code, and shares.
    const banner = a.page.getByTestId("key-request-banner");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await expect(banner).toContainText("MD needs the Pod key");
    await expect(banner).toContainText(code);
    await banner.getByRole("button", { name: "Share key" }).click();
    await expect(banner).toHaveCount(0);

    // MD unlocks by itself and can chat; Aisha reads it.
    await expect(b.page.getByLabel("Message")).toBeVisible({ timeout: 20_000 });
    await b.page.getByLabel("Message").fill("Unlocked!");
    await b.page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(a.page.getByText("Unlocked!")).toBeVisible({ timeout: 20_000 });

    // With encrypted content now in the Pod, starting over is no longer offered.
    await forgetKeyOnThisDevice(b.page);
    await b.page.goto("/explore");
    await expect(b.page.getByTestId("restore-key-card")).toBeVisible();
    await expect(b.page.getByRole("button", { name: "Nobody has the key? Start a new one" })).toHaveCount(0);
  } finally {
    await a.context.close();
    await b.context.close();
  }
});
