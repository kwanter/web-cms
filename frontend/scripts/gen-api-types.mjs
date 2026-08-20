// Reads the committed backend spec (source of truth, drift-gated in backend CI)
// and writes generated TS types. Run via "bun run gen:api-types".
import { execSync } from "node:child_process";
import { statSync } from "node:fs";

const SPEC = "../backend/storage/api-specs/openapi.json";
const OUT = "src/lib/api-types-generated.ts";

if (!statSync(SPEC).isFile()) {
  console.error("missing spec: " + SPEC + " — export it from backend first");
  process.exit(1);
}
execSync("bunx openapi-typescript " + SPEC + " -o " + OUT, { stdio: "inherit" });
