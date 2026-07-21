import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  globalTimeout: 150_000,
  globalSetup: "./e2e/global-setup.ts",
  retries: 0,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure", channel: process.platform === "win32" ? "msedge" : "chromium", ...devices["Desktop Chrome"] },
});
