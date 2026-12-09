import { test, expect } from "@playwright/test";

/**
 * Covers the OAuth redirect as far as automation honestly can: clicking
 * "Continue with Google/Apple" must send the browser to Supabase Auth's
 * /authorize endpoint for the right provider, with a redirect_to pointing at
 * our /auth/callback and carrying the invite's `next`.
 *
 * Not covered (manual only, see /docs/status.md): the provider's own consent
 * screen, the code exchange in /auth/callback with a real code, and the new
 * user's profile row. Those need real provider credentials and a real
 * Google/Apple account, which can't be automated without defeating the
 * providers' bot protection.
 */
for (const provider of ["google", "apple"] as const) {
  test(`Continue with ${provider} redirects to Supabase authorize with callback + next`, async ({ page }) => {
    const next = "/join/00000000-0000-0000-0000-000000000000";
    let authorizeUrl: URL | null = null;

    // Buttons only render for providers Auth reports as enabled; simulate that.
    await page.route("**/auth/v1/settings", (route) =>
      route.fulfill({ json: { external: { email: true, google: true, apple: true } } })
    );

    // Stop at Supabase's /authorize: don't hit the provider at all.
    await page.route("**/auth/v1/authorize**", async (route) => {
      authorizeUrl = new URL(route.request().url());
      await route.abort();
    });

    await page.goto(`/sign-up?next=${encodeURIComponent(next)}`);
    await page.getByRole("button", { name: new RegExp(`Continue with ${provider}`, "i") }).click();

    await expect.poll(() => authorizeUrl?.toString() ?? null).not.toBeNull();
    const url = authorizeUrl as unknown as URL;
    expect(url.searchParams.get("provider")).toBe(provider);

    const redirectTo = new URL(url.searchParams.get("redirect_to") ?? "");
    expect(redirectTo.pathname).toBe("/auth/callback");
    expect(redirectTo.searchParams.get("next")).toBe(next);
  });
}

test("no OAuth buttons (or divider) when the project reports no providers enabled", async ({ page }) => {
  await page.route("**/auth/v1/settings", (route) =>
    route.fulfill({ json: { external: { email: true, google: false, apple: false } } })
  );
  await page.goto("/sign-up");
  await expect(page.getByRole("button", { name: "Create account" })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Continue with/i })).toHaveCount(0);
  await expect(page.getByText("or", { exact: true })).toHaveCount(0);
});

test("/auth/callback without a valid code sends the user to sign-in with an error", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code&next=/dashboard");
  await expect(page).toHaveURL((url) => url.pathname === "/sign-in" && url.searchParams.has("error"));
  await expect(page.getByText("That sign-in link has expired or was already used.")).toBeVisible();
});

test("/auth/callback refuses to redirect off-site", async ({ page }) => {
  // No valid code, so this also lands on sign-in -- the point is it never
  // navigates to the attacker's host.
  await page.goto("/auth/callback?code=x&next=//evil.example");
  expect(new URL(page.url()).host).not.toBe("evil.example");
});
