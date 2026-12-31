#!/usr/bin/env node
/**
 * TICKET-06: fail CI when the committed generated API types are stale.
 *
 * Regenerates the TypeScript schema from the committed frontend/openapi.json
 * into a temp file and diffs it against the committed
 * src/lib/generated/api-schema.ts. A mismatch means someone changed the spec
 * (or the codegen tool) without regenerating — run `npm run gen:api-types`
 * (or `npm run sync:api-spec`) and commit the result.
 *
 * This mirrors the backend Scramble spec-drift gate: the OpenAPI spec is the
 * source of truth for wire types, and drift fails the build rather than
 * silently diverging.
 *
 * Exit 0 when in sync, 1 on drift, 2 when inputs are missing.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const SPEC = join(ROOT, "openapi.json");
const BACKEND_SPEC = join(ROOT, "..", "backend", "storage", "api-specs", "openapi.json");
const COMMITTED = join(ROOT, "src", "lib", "generated", "api-schema.ts");

if (!existsSync(SPEC)) {
  console.error("[check-api-types] frontend/openapi.json missing — run `npm run sync:api-spec`");
  process.exit(2);
}
// A standalone frontend checkout can check its own generated files. CI must
// also verify that code generation starts from the canonical backend export.
if (process.env.CI === "true" || existsSync(BACKEND_SPEC)) {
  if (!existsSync(BACKEND_SPEC) || !readFileSync(BACKEND_SPEC).equals(readFileSync(SPEC))) {
    console.error("[check-api-types] Backend and frontend OpenAPI specs differ or the backend export is missing. Run npm run sync:api-spec.");
    process.exit(1);
  }
}
if (!existsSync(COMMITTED)) {
  console.error("[check-api-types] src/lib/generated/api-schema.ts missing — run `npm run gen:api-types`");
  process.exit(2);
}

const tmp = mkdtempSync(join(tmpdir(), "api-types-"));
const regenerated = join(tmp, "api-schema.ts");

try {
  execFileSync("npx", ["openapi-typescript", SPEC, "-o", regenerated], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "inherit"],
  });

  const expected = readFileSync(regenerated, "utf8");
  const actual = readFileSync(COMMITTED, "utf8");

  if (expected !== actual) {
    console.error(
      "[check-api-types] DRIFT: src/lib/generated/api-schema.ts is out of date with openapi.json.\n" +
        "Run `npm run gen:api-types` (or `npm run sync:api-spec` to also pull a fresh backend spec) and commit.",
    );
    process.exit(1);
  }

  console.log("[check-api-types] OK — generated API types match openapi.json");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
