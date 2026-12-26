import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
for (const width of [1440, 1024, 768, 390, 375, 320]) {
  test("responsive match centre at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto("/");
    await expect(page.locator(".live")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: ".tmp/match-" + width + ".png" });
    for (const name of [
      "Overview",
      "Scorecard",
      "Commentary",
      "Leaderboard",
      ...(width < 841 ? ["Fan zone"] : []),
    ]) {
      await page.locator(".tabs").getByText(name).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await page.getByText("Join free", { exact: true }).first().click();
    await expect(page.getByLabel("Display name")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
test("signup, live delivery, lock, ranks, chat, grounding, logout, login, fan authorization", async ({
  page,
  request,
}) => {
  const email = randomUUID() + "@example.org",
    password = "Test" + randomUUID();
  await page.goto("/");
  await page.getByText("Join free", { exact: true }).first().click();
  await page.getByLabel("Display name").fill("Test Fan");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByText("Create account", { exact: true }).click();
  await expect(page.locator(".account")).toHaveText("Test Fan");
  const seq = await page.locator("footer").innerText();
  await expect(page.locator("footer")).not.toHaveText(seq);
  await page.getByRole("button", { name: "6-10" }).click();
  await page.getByRole("button", { name: "Lock prediction" }).click();
  await expect(page.getByText("Prediction locked")).toBeVisible();
  await page.locator(".tabs").getByText("Leaderboard").click();
  await expect(page.locator(".stats").first()).toContainText("Rank #");
  const message = "<img src=x onerror=alert(1)> great ball";
  await page.getByLabel("Message").fill(message);
  await page.getByLabel("Send", { exact: true }).click();
  await expect(page.getByText(message)).toHaveCount(1);
  await expect(page.locator(".log img")).toHaveCount(0);
  await page.getByText("Ask the Match").click();
  await page.getByText("Who is the top scorer?").click();
  await expect(page.locator(".log")).toContainText("Top scorer:");
  await page.reload();
  await page.locator(".account").click();
  await expect(page.getByText("Generate one ball")).toHaveCount(0);
  const token = await page.evaluate(
    () => JSON.parse(localStorage.getItem("account")!).token,
  );
  expect(
    (
      await request.post("/api/matches/demo/simulate", {
        headers: { Authorization: "Bearer " + token },
      })
    ).status(),
  ).toBe(403);
  await page.getByText("Sign out").click();
  await page.getByText("Sign in", { exact: true }).first().click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrongpass1");
  await page.locator("dialog .primary").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password").fill(password);
  await page.locator("dialog .primary").click();
  await expect(page.locator(".account")).toHaveText("Test Fan");
});
test("offline reconnect keeps last score visibly stale and catches up", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator(".live")).toBeVisible();
  const old = await page.evaluate(() => Number(localStorage.getItem("cursor")));
  await context.setOffline(true);
  await expect(page.locator(".stale")).toBeVisible();
  await page.waitForTimeout(3500);
  await context.setOffline(false);
  await expect(page.locator(".live")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => Number(localStorage.getItem("cursor"))))
    .toBeGreaterThan(old + 1);
});
