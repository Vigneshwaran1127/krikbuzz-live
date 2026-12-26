import { test, expect } from "@playwright/test";
test("installed worker caches only the public shell, reloads offline and resyncs", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator(".live")).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const last = await page.evaluate(() => localStorage.getItem("cursor"));
  const paths = await page.evaluate(async () => {
    const cache = await caches.open("krikbuzz-shell-v1");
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  expect(paths).toContain("/");
  expect(paths.some((p) => p.startsWith("/api/"))).toBe(false);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".stale")).toHaveText("Offline");
  await expect(page.locator(".last")).toContainText("Last known");
  await page.locator(".tabs").getByText("Scorecard").click();
  await expect(page.locator("table").first()).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator(".live")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("cursor")))
    .not.toEqual(last);
});
test("voice result can be edited before sending via Ask", async ({ page }) => {
  await page.addInitScript(() => {
    class Speech {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() {
        this.onresult?.({ results: [[{ transcript: "How many fours" }]] });
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.stop();
      }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Speech });
  });
  await page.goto("/");
  await expect(page.locator(".live")).toBeVisible();
  await page.getByText("Ask the Match").click();
  await page.getByText("Voice input", { exact: true }).click();
  await expect(page.getByLabel("Question")).toHaveValue("How many fours");
  await page.getByText("Stop listening").click();
  await page.getByLabel("Question").fill("How many sixes?");
  await page.getByLabel("Send", { exact: true }).click();
  await expect(page.locator(".log")).toContainText("sixes.");
});
