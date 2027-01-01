import { existsSync } from "node:fs";

import { defineConfig } from "@playwright/test";

// Load local env the way Next.js does, without adding a dotenv dependency.
// Node >= 20.12 provides loadEnvFile.
try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local is optional (e.g. CI injects env vars directly)
}

// Helium is a Chromium fork, so Playwright drives it over the same protocol.
// E2E_BROWSER_EXECUTABLE points at another Chromium build; without Helium
// (CI, Linux) Playwright falls back to its bundled Chromium.
const HELIUM_EXECUTABLE = "/Applications/Helium.app/Contents/MacOS/Helium";

function browserExecutable(): string | undefined {
  const configured = process.env.E2E_BROWSER_EXECUTABLE?.trim();
  if (configured) {
    if (!existsSync(configured)) {
      throw new Error(`E2E_BROWSER_EXECUTABLE does not exist: ${configured}`);
    }
    return configured;
  }

  return existsSync(HELIUM_EXECUTABLE) ? HELIUM_EXECUTABLE : undefined;
}

const standalone = process.env.CI_SMOKE_STANDALONE === "1";
const fixtureURL = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./e2e",
  // A cold Next.js dev compile can outlast Playwright's 30 s default.
  timeout: 60_000,
  // The suite drives one local server. Playwright manages readiness and cleanup in CI.
  webServer: standalone ? {
    command: "node e2e/serve-validation.mjs",
    url: fixtureURL,
    env: {
      HOSTNAME: "127.0.0.1",
      PORT: "3000",
      FRONTEND_URL: fixtureURL,
      CMS_FRONTEND_URL: "http://localhost:3000",
    },
    reuseExistingServer: false,
    timeout: 60_000,
  } : undefined,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: standalone ? fixtureURL : process.env.E2E_BASE_URL ?? "http://localhost:3000",
    launchOptions: { executablePath: browserExecutable() },
  },
});
