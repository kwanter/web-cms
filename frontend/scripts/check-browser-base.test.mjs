import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const script = join(dirname(fileURLToPath(import.meta.url)), "check-browser-base.mjs");
const selected = {
  FRONTEND_URL: "https://public.example.test",
  CMS_FRONTEND_URL: "https://cms.example.test",
  NEXT_PUBLIC_BACKEND_API_BASE_URL: "https://cms-api.example.test/api/v1",
  NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL: "https://api.public.example.test",
  PRODUCTION_API_URL: "https://api.public.example.test/api/v1/public",
};

function run(overrides = {}, files = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "cms-release-origins-"));
  const env = { ...process.env, NODE_ENV: "production", ...selected, ...overrides };
  delete env.__NEXT_PROCESSED_ENV;
  try {
    for (const [name, value] of Object.entries(files)) writeFileSync(join(cwd, name), value);
    const result = spawnSync(process.execPath, [script], { cwd, env, encoding: "utf8", timeout: 10_000 });
    expect(result.error).toBeUndefined();
    return result;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test("accepts the complete explicit split-origin release target", () => {
  expect(run().status).toBe(0);
});

test("accepts the production single-level admin-api topology", () => {
  const result = run({
    FRONTEND_URL: "https://pn-tanahgrogot.go.id",
    CMS_FRONTEND_URL: "https://admin.pn-tanahgrogot.go.id",
    NEXT_PUBLIC_BACKEND_API_BASE_URL: "https://admin-api.pn-tanahgrogot.go.id/api/v1",
    NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL: "https://api.pn-tanahgrogot.go.id",
    PRODUCTION_API_URL: "https://api.pn-tanahgrogot.go.id/api/v1/public",
  });
  expect(result.status).toBe(0);
});

test("the release workflow passes explicit split origins without deriving the admin API", () => {
  const workflow = readFileSync(join(dirname(script), "../../.github/workflows/release.yml"), "utf8");
  for (const key of ["FRONTEND_URL", "CMS_FRONTEND_URL", "NEXT_PUBLIC_BACKEND_API_BASE_URL", "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL"]) {
    expect(workflow.includes(`${key}: \${{ vars.${key} }}`), key).toBe(true);
  }
  expect(workflow.includes('NEXT_PUBLIC_BACKEND_API_BASE_URL="${PRODUCTION_API_URL%/public}"')).toBe(false);
});

test.each(Object.keys(selected).filter((key) => key !== "PRODUCTION_API_URL"))(
  "rejects a missing explicit %s instead of deriving it",
  (key) => {
    const result = run({ [key]: "" });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(key);
  },
);

test.each([
  ["CMS_FRONTEND_URL", "https://public.example.test"],
  ["CMS_FRONTEND_URL", "https://other.example.test"],
  ["NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://api.public.example.test/api/v1"],
  ["NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://api.cms.example.test/api/v1"],
  ["NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://cms.example.test/api/v1"],
  ["NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "https://cms-api.example.test"],
  ["NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "https://unrelated.example.test"],
])("rejects inconsistent %s", (key, value) => {
  expect(run({ [key]: value }).status).not.toBe(0);
});

test.each([
  ["CMS_FRONTEND_URL", "http://cms.example.test"],
  ["CMS_FRONTEND_URL", "https://cms.example.test/cms"],
  ["CMS_FRONTEND_URL", "https://operator:private@cms.example.test"],
  ["CMS_FRONTEND_URL", "https://cms.example.test?token=private"],
  ["NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://cms-api.example.test/api/v1/public"],
  ["NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "https://api.public.example.test/storage"],
])("rejects malformed %s without echoing credentials", (key, value) => {
  const result = run({ [key]: value });
  expect(result.status).not.toBe(0);
  expect(result.stderr).not.toContain("operator:private");
  expect(result.stderr).not.toContain("token=private");
});

test.each(["https://localhost", "https://127.1.2.3", "https://[::1]", "https://[::]", "https://[0:0:0:0:0:0:0:0]", "https://[::ffff:127.0.0.1]", "https://cms.localhost"])(
  "rejects loopback CMS origin %s",
  (origin) => expect(run({ CMS_FRONTEND_URL: origin }).status).not.toBe(0),
);

test("honors dotenv precedence and explicit process overrides", () => {
  const files = { ".env.local": "CMS_FRONTEND_URL=https://wrong.example.test\n" };
  const fromFile = { ...selected };
  delete fromFile.CMS_FRONTEND_URL;
  const cwd = mkdtempSync(join(tmpdir(), "cms-dotenv-precedence-"));
  try {
    writeFileSync(join(cwd, ".env.local"), files[".env.local"]);
    const env = { ...process.env, ...fromFile, NODE_ENV: "production" };
    delete env.CMS_FRONTEND_URL;
    delete env.__NEXT_PROCESSED_ENV;
    const bad = spawnSync(process.execPath, [script], { cwd, env, encoding: "utf8" });
    expect(bad.status).not.toBe(0);
    const good = spawnSync(process.execPath, [script], { cwd, env: { ...env, CMS_FRONTEND_URL: selected.CMS_FRONTEND_URL }, encoding: "utf8" });
    expect(good.status).toBe(0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
