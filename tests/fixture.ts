import { createApp } from "../server/app.js";
import { config } from "../server/config.js";
import { test as base } from "@playwright/test";
import { once } from "node:events";
import assert from "node:assert/strict";

// Own the disposable service inside the Playwright worker. No external
// command tree or platform-specific process killing during teardown.
export const test = base.extend<Record<never, never>, { matchOrigin: string }>({
  matchOrigin: [
    // Playwright requires a destructured first argument even without dependencies.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const service = createApp(
        config({
          DB_FILE: ":memory:",
          NODE_ENV: "test",
          OVERS: "20",
          TICK_MS: "1500",
          AI_RPM: "12",
        }),
        {
          async generate(prompt) {
            if (prompt.startsWith("Classify"))
              return { allowed: true, reason: "safe" };
            if (prompt.startsWith("Select")) return { indices: [0, 1, 2] };
            return { style: "direct", support: -1 };
          },
        },
      );
      for (let i = 0; i < 50; i++)
        service.db.tick(
          ([0, 1, 2, 4, 6, 0, 1, 0, 2, 1, "W", 0] as const)[i % 12],
        );
      try {
        service.server.listen(0, "127.0.0.1");
        await once(service.server, "listening");
        const addr = service.server.address();
        assert.ok(addr && typeof addr !== "string");
        service.start();
        await use("http://127.0.0.1:" + addr.port);
      } finally {
        await service.close();
      }
    },
    { scope: "worker" },
  ],
  baseURL: async ({ matchOrigin }, use) => use(matchOrigin),
});
export { expect } from "@playwright/test";
