import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  globalTimeout: 150_000,
  retries: 0,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure", channel: process.platform === "win32" ? "msedge" : "chromium", ...devices["Desktop Chrome"] },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev -p 3100",
    url: "http://127.0.0.1:3100",
    timeout: 120_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: "file:./e2e.db", ADMIN_PASSWORD: "E2E-Admin-Password!", SESSION_SECRET: "e2e-session-secret-at-least-thirty-two-characters", EXAM_CODE: "AI2026" },
  },
});
