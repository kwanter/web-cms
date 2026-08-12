import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Executable server/client-boundary regression checks.
 * Client Components must not import signed transport or server cms-client.
 * cms-mappers must not import cms-client.
 */
describe("server/browser transport boundary", () => {
  const ROOT = process.cwd();

  function listFiles(dir: string, acc: string[] = []): string[] {
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return acc;
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === "node_modules" || entry.startsWith(".")) continue;
        listFiles(full, acc);
      } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
        if (full.endsWith(".test.ts") || full.endsWith(".test.tsx")) continue;
        acc.push(full);
      }
    }
    return acc;
  }

  function isClientComponent(file: string): boolean {
    const head = readFileSync(file, "utf8").slice(0, 400);
    return /^["']use client["']/.test(head.trimStart());
  }

  it("no Client Component imports cms-client or cms-transport", () => {
    const offenders: string[] = [];
    for (const file of listFiles(path.join(ROOT, "src"))) {
      if (!isClientComponent(file)) continue;
      const text = readFileSync(file, "utf8");
      if (
        /from\s+["']@\/lib\/cms-client["']/.test(text) ||
        /from\s+["']@\/lib\/cms-transport["']/.test(text)
      ) {
        offenders.push(path.relative(ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("cms-mappers does not import cms-client", () => {
    // cms-mappers is now a barrel re-exporting from src/lib/cms-mappers/.
    // Scan the barrel plus every file in the directory tree so the browser
    // boundary guarantee covers the split modules, not just the top-level file.
    const mapperFiles = [
      path.join(ROOT, "src/lib/cms-mappers.ts"),
      ...listFiles(path.join(ROOT, "src/lib/cms-mappers")),
    ];
    const combined = mapperFiles
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    expect(combined).not.toMatch(/from\s+["']@\/lib\/cms-client["']/);
    expect(combined).toMatch(/resolveBrowserMediaUrl/);
  });

  it("cms-client and cms-transport declare server-only", () => {
    for (const rel of ["src/lib/cms-client.ts", "src/lib/cms-transport.ts"]) {
      const text = readFileSync(path.join(ROOT, rel), "utf8");
      expect(text).toMatch(/import\s+["']server-only["']/);
    }
  });

  it("browser client has no node/crypto/secret imports", () => {
    const text = readFileSync(
      path.join(ROOT, "src/lib/cms-browser-client.ts"),
      "utf8",
    );
    expect(text).not.toMatch(/node:crypto|node:http|createHmac|BACKEND_API_SHARED_SECRET|server-only/);
  });
});
