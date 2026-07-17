import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    exclude: ["**/node_modules/**", "**/.next/**"],
    setupFiles: ["./vitest.setup.tsx"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
    pool: "forks",
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "vitest.setup.tsx",
        "**/*.d.ts",
        "**/*.test.{ts,tsx}",
        "**/app/**/page.tsx",
        "**/app/layout.tsx",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
