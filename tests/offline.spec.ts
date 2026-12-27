import { test, expect } from "./fixture.js";
test("installed worker caches only the public shell, reloads offline and resyncs", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator(".live")).toBeVisible();
  await expect(
    page
      .locator(".delivery")
      .filter({ hasText: "Local AI commentary" })
      .first(),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const last = await page.evaluate(() => localStorage.getItem("cursor"));
  const paths = await page.evaluate(async () => {
    const cache = await caches.open("krikbuzz-shell-v1");
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  expect(paths).toContain("/");
  expect(paths).toEqual(
    expect.arrayContaining([
      "/icon192.png",
      "/icon512.png",
      "/manifest.webmanifest",
    ]),
  );
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    )!;
    const manifest = await (await fetch(link.href)).json();
    const sizes = await Promise.all(
      manifest.icons.map(async (i: { src: string }) => {
        const image = new Image();
        image.src = i.src;
        await image.decode();
        return [image.width, image.height];
      }),
    );
    const registration = await navigator.serviceWorker.ready;
    return {
      sizes,
      mode: manifest.display,
      start: new URL(manifest.start_url, link.href).href,
      scope: registration.scope,
    };
  });
  expect(manifest.sizes).toEqual([
    [192, 192],
    [512, 512],
  ]);
  expect(manifest.mode).toBe("standalone");
  expect(manifest.start).toBe(manifest.scope);
  expect(paths.some((p) => p.startsWith("/api/"))).toBe(false);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".stale")).toHaveText("Offline");
  await expect(page.locator(".last")).toContainText("Last known");
  await expect(
    page
      .locator(".delivery")
      .filter({ hasText: "Local AI commentary" })
      .first(),
  ).toBeVisible();
  await page.locator(".tabs").getByText("Scorecard").click();
  await expect(page.locator("table").first()).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator(".live")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("cursor")))
    .not.toEqual(last);
});
test("microphone denial leaves a usable text question", async ({ page }) => {
  await page.addInitScript(() => {
    class Denied {
      onerror?: (e: unknown) => void;
      onend?: () => void;
      start() {
        queueMicrotask(() => {
          this.onerror?.({ error: "not-allowed" });
          this.onend?.();
        });
      }
      abort() {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Denied });
  });
  await page.goto("/");
  await expect(page.locator(".live")).toBeVisible();
  await page.getByText("Ask the Match").click();
  await page.getByText("Voice input", { exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Microphone permission denied",
  );
  await page.getByLabel("Question").fill("What is the score?");
  await page.getByLabel("Send", { exact: true }).click();
  await expect(page.locator(".log")).toContainText("overs.");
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
