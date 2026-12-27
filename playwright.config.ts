import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  workers: 1,
  use: {
    channel: process.platform === "win32" ? "chrome" : undefined,
    trace: "retain-on-failure",
  },
});
