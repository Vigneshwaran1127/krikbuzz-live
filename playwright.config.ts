import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4318",
    channel: process.platform === "win32" ? "chrome" : undefined,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node --import tsx tests/fixture.ts",
    url: "http://127.0.0.1:4318/api/health",
    reuseExistingServer: false,
  },
});
