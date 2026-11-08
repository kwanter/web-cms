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

export default defineConfig({
  testDir: "./e2e",
  // A cold Next.js dev compile can outlast Playwright's 30 s default.
  timeout: 60_000,
  // The suite drives one local dev server; keep the requests serial.
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    launchOptions: { executablePath: browserExecutable() },
  },
});
