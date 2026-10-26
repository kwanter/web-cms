import { defineConfig } from "@playwright/test";

// Load local secrets (BROWSERBASE_API_KEY et al.) the way Next.js does,
// without adding a dotenv dependency. Node >= 20.12 provides loadEnvFile.
try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local is optional (e.g. CI injects env vars directly)
}

export default defineConfig({
  testDir: "./e2e",
  // Cloud browsers add network latency; give tests room.
  timeout: 60_000,
  // Free plan concurrency is limited (3 sessions); keep workers at 1.
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
  },
});
