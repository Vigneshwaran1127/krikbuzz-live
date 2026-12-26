import { test, expect } from "@playwright/test";
test("one missing ball causes ordered REST recovery and duplicate suppression", async ({
  page,
}) => {
  // Proxy only the test page. Drop its first live ball, then repeat the next frame.
  let skipped = 0,
    duplicated = false;
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/balls?since=")) requests.push(r.url());
  });
  await page.routeWebSocket("**/ws?*", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === "ball" && !skipped) {
        skipped = message.seq;
        return;
      }
      socket.send(raw);
      if (message.type === "ball" && !duplicated) {
        duplicated = true;
        socket.send(raw);
      }
    });
  });
  await page.goto("/");
  await expect(page.locator(".live")).toBeVisible();
  await expect
    .poll(() => requests.length, { timeout: 10000 })
    .toBeGreaterThan(0);
  expect(requests[0]).toContain("since=" + (skipped - 1));
  await expect
    .poll(() => page.evaluate(() => Number(localStorage.getItem("cursor"))))
    .toBeGreaterThanOrEqual(skipped + 1);
  expect(duplicated).toBe(true);
  await page.locator(".tabs").getByText("Commentary").click();
  const numbers = await page.locator(".delivery > b").allTextContents();
  expect(numbers.length).toBeGreaterThan(2);
  expect(
    await page.evaluate(() => {
      const rows = JSON.parse(localStorage.getItem("score")!).balls as {
        seq: number;
      }[];
      return rows.every((b, i) => i === 0 || b.seq === rows[i - 1].seq + 1);
    }),
  ).toBe(true);
});
