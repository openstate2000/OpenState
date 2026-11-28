import { defineConfig, devices } from "@playwright/test";

// End-to-end checks against the local dev server and the local database
// (Testing & Validation Plan TC-A11Y-001..003, TC-WEB-014/015).
//   npm run test:e2e
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "th-TH",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: "http://localhost:3000/api/health", reuseExistingServer: true, timeout: 120_000 },
});
