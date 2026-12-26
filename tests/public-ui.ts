import { chromium, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import assert from "node:assert/strict";
const origin = parse(readFileSync(".env.production")).PUBLIC_ORIGIN;
assert.ok(origin === process.argv[2] && origin.startsWith("https://"));
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "chrome" : undefined,
});
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await page.goto(origin);
  await expect(page.locator(".live")).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440, 1024, 768, 390, 375, 320]) {
    await page.setViewportSize({ width, height: width < 500 ? 740 : 960 });
    for (const name of [
      "Overview",
      "Scorecard",
      "Commentary",
      "Leaderboard",
      ...(width <= 840 ? ["Fan zone"] : []),
    ]) {
      await page.locator(".tabs").getByText(name).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await expect(page.locator("footer")).toContainText("Simulated match");
    await page.getByRole("button", { name: "Privacy", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Google Gemini");
    await page.keyboard.press("Escape");
    await page.getByText("Join free", { exact: true }).first().click();
    await expect(page.getByLabel("Display name")).toBeVisible();
    await page.keyboard.press("Escape");
    console.log("PASS tabs, width, simulated label, privacy and join", width);
  }
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const last = await page.evaluate(() =>
    Number(localStorage.getItem("cursor")),
  );
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".stale")).toHaveText("Offline");
  await expect(page.locator(".last")).toContainText("Last known");
  await page.waitForTimeout(5500);
  await context.setOffline(false);
  await expect(page.locator(".live")).toBeVisible({ timeout: 15000 });
  await expect
    .poll(() => page.evaluate(() => Number(localStorage.getItem("cursor"))), {
      timeout: 15000,
    })
    .toBeGreaterThan(last + 1);
  assert.deepEqual(errors, []);
  console.log("PASS public offline reload, stale score and reconnect");
} finally {
  await browser.close();
}
