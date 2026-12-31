import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    // Playwright owns e2e/*.spec.ts (npm run test:e2e); Vitest must not
    // collect them — they crash outside the Playwright runner.
    exclude: ["**/node_modules/**", "**/.next/**", "e2e/**"],
    setupFiles: ["./vitest.setup.tsx"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
    pool: "forks",
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      // Count unimported application modules as uncovered as well.
      include: ["src/**/*.{ts,tsx}"],
      // Exclude build artifacts so the v8 source-map transformer doesn't try
      // to parse Next.js .next chunks (which crash with undefined sourcemap
      // segments) when computing coverage for untested files.
      exclude: [
        "node_modules/",
        ".next/",
        "vitest.setup.tsx",
        "**/*.d.ts",
        "**/*.test.{ts,tsx}",
        "**/app/layout.tsx",
        "scripts/",
      ],
      thresholds: {
        lines: 75,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
