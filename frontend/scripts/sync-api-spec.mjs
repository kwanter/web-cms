#!/usr/bin/env node
/**
 * TICKET-06: sync the backend-generated OpenAPI spec into the frontend and
 * regenerate the typed schema.
 *
 * The frontend deploys separately from the backend, so it keeps its own
 * committed copy of the spec (frontend/openapi.json) as the codegen input.
 * When the backend API contract changes, a developer runs this script to pull
 * the fresh spec and regenerate src/lib/generated/api-schema.ts, then commits
 * both. CI's `check:api-types` fails if the generated file is stale.
 *
 * Source of truth: backend/storage/api-specs/openapi.json (produced by
 * `composer scramble:export`).
 *
 * Exit 0 on success, 1 on failure.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const BACKEND_SPEC = join(ROOT, "..", "backend", "storage", "api-specs", "openapi.json");
const FRONTEND_SPEC = join(ROOT, "openapi.json");

if (!existsSync(BACKEND_SPEC)) {
  console.error(
    `[sync-api-spec] backend spec not found at ${BACKEND_SPEC}\n` +
      "Run `composer scramble:export` in backend/ first (or sync from a checkout that has the backend).",
  );
  process.exit(1);
}

copyFileSync(BACKEND_SPEC, FRONTEND_SPEC);
console.log(`[sync-api-spec] copied spec → ${FRONTEND_SPEC}`);

execFileSync("npx", ["openapi-typescript", "./openapi.json", "-o", "./src/lib/generated/api-schema.ts"], {
  cwd: ROOT,
  stdio: "inherit",
});
console.log("[sync-api-spec] regenerated src/lib/generated/api-schema.ts");
console.log("[sync-api-spec] OK — commit openapi.json and api-schema.ts together.");
