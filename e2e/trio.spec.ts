import { test, expect, type Page } from "@playwright/test";
import {
  createPod,
  dbTarget,
  runSql,
  dashboardJson,
  finishOnboarding,
  joinPod,
  newMember,
  onPath,
  pinTodayExpedition,
  readInviteLink,
  streakCount,
} from "./helpers";

// Chromium's fake microphone, so the voice-note recorder works headless.
test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

async function lockInQuiz(page: Page) {
  await page.goto("/explore");
  await expect(page.getByTestId("session-panel")).toBeVisible();
  await page.getByRole("button", { name: "Let's play" }).click();
  await page.getByRole("radio").first().click();
  await page.getByRole("button", { name: /Lock in my (answer|guess)/ }).click();
  // The last member in completes the session, which shows the result instead.
  await expect(page.getByText(/^Your (answer|guess):/).or(page.getByTestId("quiz-result"))).toBeVisible();
}

/**
 * Trio, end to end with three browser contexts: invite + join (the third
 * member through Settings), the all-three streak rule, a three-way quiz
 * (one answers, both others guess), and encrypted Chat with text, a voice
 * note and a doodle reaching everyone.
 */
test("trio: invite, join, streak, Explore and Chat across three members", async ({ browser }) => {
  test.setTimeout(300_000);
  const a = await newMember(browser);
  const b = await newMember(browser);
  const c = await newMember(browser, { microphone: true });
  const signedUrlRequests: string[] = [];
  for (const m of [a, b, c]) {
    m.page.on("request", (r) => r.url().includes("/object/sign/") && signedUrlRequests.push(r.url()));
  }

  try {
    await test.step("A creates a Trio; B joins from onboarding, C from Settings", async () => {
      const firstInvite = await createPod(a.page, "Avery", "Trio");
      await joinPod(b.page, firstInvite, "Sam");
      await finishOnboarding(a.page);
      await finishOnboarding(b.page);

      await a.page.goto("/settings");
      const card = a.page.getByTestId("invite-member-card");
      await expect(card).toContainText("one seat left");
      await card.getByRole("button", { name: "Create invite link" }).click();
      const secondInvite = await readInviteLink(a.page);
      // Same Pod key in both links: the key is reused, never regenerated.
      expect(secondInvite.split("#k=")[1]).toBe(firstInvite.split("#k=")[1]);

      await joinPod(c.page, secondInvite, "Rio");
      await finishOnboarding(c.page);

      const dash = await dashboardJson(c.page);
      expect(dash.members.map((m) => m.displayName).sort()).toEqual(["Avery", "Rio", "Sam"]);
      await a.page.goto("/settings");
      await expect(a.page.getByTestId("invite-member-card")).toHaveCount(0);
    });

    await test.step("Explore quiz: two of three keys don't count, three do", async () => {
      await pinTodayExpedition(a.page, "persona-free-saturday");
      await lockInQuiz(a.page);
      await lockInQuiz(b.page);
      await expect(await streakCount(a.page)).toHaveText("0");

      await lockInQuiz(c.page);
      await expect(c.page.getByTestId("quiz-tally")).toHaveText(/of 2 guessed right/);
      await expect(await streakCount(c.page)).toHaveText("1");
      await b.page.goto("/explore");
      await expect(b.page.getByTestId("quiz-tally")).toBeVisible();
    });

    await test.step("Chat: text reaches both others, with the activity card", async () => {
      for (const m of [a, b, c]) await m.page.goto("/chat");
      await expect(a.page.getByTestId("activity-card")).toBeVisible();

      await a.page.getByLabel("Message").fill("Hello from Avery 👋");
      await a.page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(b.page.getByText("Hello from Avery 👋")).toBeVisible({ timeout: 20_000 });
      await expect(c.page.getByText("Hello from Avery 👋")).toBeVisible({ timeout: 20_000 });
    });

    await test.step("Chat: a voice note records, uploads encrypted and plays back", async () => {
      await c.page.getByRole("button", { name: "Record a voice note" }).click();
      await expect(c.page.getByTestId("voice-recorder")).toBeVisible();
      await c.page.waitForTimeout(3_000);
      await c.page.getByRole("button", { name: "Stop and send" }).click();
      await expect(c.page.getByTestId("voice-note")).toBeVisible({ timeout: 20_000 });

      const note = a.page.getByTestId("voice-note");
      await expect(note).toBeVisible({ timeout: 20_000 });
      await note.getByRole("button", { name: "Play voice note" }).click();
      await expect(note.getByRole("button", { name: "Pause voice note" })).toBeVisible();
      await expect(note.getByText("Couldn't play this one")).toHaveCount(0);
    });

    await test.step("Chat: a doodle arrives in-app for the others", async () => {
      await c.page.goto("/dashboard"); // away from Chat, so the doodle stays unread for C
      await b.page.getByRole("button", { name: "Draw a doodle" }).click();
      const canvas = b.page.getByTestId("doodle-canvas");
      const box = (await canvas.boundingBox())!;
      await b.page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
      await b.page.mouse.down();
      for (let i = 1; i <= 10; i++) {
        await b.page.mouse.move(box.x + box.width * (0.2 + i * 0.05), box.y + box.height * (0.3 + (i % 2) * 0.2));
      }
      await b.page.mouse.up();
      await b.page.getByRole("button", { name: "Send doodle" }).click();
      await expect(a.page.getByTestId("doodle-view")).toBeVisible({ timeout: 20_000 });

      await c.page.reload();
      const card = c.page.getByTestId("new-doodle-card");
      await expect(card).toContainText("New doodle from Sam");
      await card.click();
      await expect(c.page).toHaveURL(onPath("/chat"));
      await expect(c.page.getByTestId("doodle-view")).toBeVisible();
    });

    expect(signedUrlRequests, "voice notes must not use signed URLs").toEqual([]);

    await test.step("Dissolve deletes the Pod's encrypted media too", async () => {
      const podId = (await dashboardJson(a.page)).pod.id;
      await a.page.goto("/settings");
      await a.page.getByRole("button", { name: "Dissolve Pod" }).click();
      const dialog = a.page.getByRole("dialog");
      await dialog.getByPlaceholder("DISSOLVE OUR POD").fill("DISSOLVE OUR POD");
      await dialog.getByRole("button", { name: "Permanently dissolve this Pod" }).click();
      // Storage cleanup + row deletion: slower under a fully parallel suite.
      await expect(a.page).toHaveURL((url) => url.pathname === "/", { timeout: 30_000 });

      if (dbTarget()) {
        const rows = runSql(
          `select count(*)::int as n from storage.objects where bucket_id = 'pod-media' and name like '${podId}/%';`
        );
        expect(rows[0]?.n, "no voice notes left in Storage after dissolve").toBe(0);
      }
    });
  } finally {
    await a.context.close();
    await b.context.close();
    await c.context.close();
  }
});
