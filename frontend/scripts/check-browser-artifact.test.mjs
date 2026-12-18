// Regression tests for the release browser-artifact guard: loopback bases must
// be rejected, including IPv4-mapped IPv6 hosts (WHATWG normalizes
// [::ffff:127.0.0.1] to [::ffff:7f00:1]).
// Run with: npx vitest run scripts/check-browser-artifact.test.mjs

import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

import { normalizeBase } from "./check-browser-artifact.mjs";

test("rejects IPv4-mapped loopback bases", () => {
  expect(() => normalizeBase("https://[::ffff:127.0.0.1]/api/v1")).toThrow();
  expect(() => normalizeBase("https://[::ffff:7f00:1]/api/v1")).toThrow();
});

test("rejects dotted-quad and IPv6 loopback bases", () => {
  expect(() => normalizeBase("https://127.0.0.1/api/v1")).toThrow();
  expect(() => normalizeBase("https://127.1.2.3/api/v1")).toThrow();
  expect(() => normalizeBase("https://[::1]/api/v1")).toThrow();
  expect(() => normalizeBase("https://[::]/api/v1")).toThrow();
  expect(() => normalizeBase("https://localhost/api/v1")).toThrow();
  expect(() => normalizeBase("https://api.cms.localhost./api/v1")).toThrow();
});

test("rejects non-HTTPS, credentialed, and non-api/v1 bases", () => {
  expect(() => normalizeBase("http://api.example.com/api/v1")).toThrow();
  expect(() => normalizeBase("https://user:pass@api.example.com/api/v1")).toThrow();
  expect(() => normalizeBase("https://api.example.com/other")).toThrow();
});

test("accepts public HTTPS bases and trims trailing slashes", () => {
  expect(normalizeBase("https://api.example.com/api/v1/")).toBe("https://api.example.com/api/v1");
  expect(normalizeBase("https://api.pn-tanahgrogot.go.id/api/v1")).toBe(
    "https://api.pn-tanahgrogot.go.id/api/v1",
  );
});

const selected = {
  FRONTEND_URL: "https://public.example.test",
  CMS_FRONTEND_URL: "https://cms.example.test",
  NEXT_PUBLIC_BACKEND_API_BASE_URL: "https://cms-api.example.test/api/v1",
  NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL: "https://api.public.example.test",
  PRODUCTION_API_URL: "https://api.public.example.test/api/v1/public",
};
const guard = join(dirname(fileURLToPath(import.meta.url)), "check-browser-artifact.mjs");

function artifact(options = {}) {
  const root = mkdtempSync(join(tmpdir(), "cms-receipt-test-"));
  mkdirSync(join(root, ".next/static/chunks"), { recursive: true });
  writeFileSync(join(root, ".next/BUILD_ID"), "receipt-test-build");
  const media = options.media || selected.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL;
  writeFileSync(join(root, ".next/static/chunks/client.js"), `
    function adminBase() { const raw = ${JSON.stringify(selected.NEXT_PUBLIC_BACKEND_API_BASE_URL)};
      const normalized = normalizeUrl(raw, "NEXT_PUBLIC_BACKEND_API_BASE_URL");
      if (!normalized) throw new Error("is the browser/admin base"); return normalized; }
    function mediaBase() { const raw = ${JSON.stringify(media)};
      return normalizeUrl(raw, "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL"); }
  `);
  const host = options.cmsHost || "cms.example.test";
  const headers = [
    { source: "/:path*", has: [{ type: "host", value: "public\\.example\\.test" }], headers: [{ key: "Content-Security-Policy", value: "connect-src 'self'; media-src https://api.public.example.test" }] },
    { source: "/:path*", has: [{ type: "host", value: host.replaceAll(".", "\\.") }], headers: [{ key: "Content-Security-Policy", value: options.cmsPolicy || "connect-src 'self' https://cms-api.example.test" }] },
  ];
  writeFileSync(join(root, ".next/routes-manifest.json"), JSON.stringify({ headers }));
  return root;
}

function run(root, mode, overrides = {}) {
  const env = { ...process.env, ...selected, ...overrides };
  delete env.__NEXT_PROCESSED_ENV;
  const result = spawnSync(process.execPath, [guard, ...(mode ? [mode] : [])], { cwd: root, env, encoding: "utf8", timeout: 10_000 });
  expect(result.error).toBeUndefined();
  return result;
}

test("records all selected non-secret origins and the serialized host headers", () => {
  const root = artifact();
  try {
    expect(run(root, "--record").status).toBe(0);
    const receipt = JSON.parse(readFileSync(join(root, ".next/browser-artifact.json"), "utf8"));
    expect(receipt.version).toBe(2);
    expect(receipt.base).toBe(selected.NEXT_PUBLIC_BACKEND_API_BASE_URL);
    expect(receipt.publicMediaOrigin).toBe(selected.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL);
    expect(receipt.cmsFrontendOrigin).toBe(selected.CMS_FRONTEND_URL);
    expect(receipt.publicFrontendOrigin).toBe(selected.FRONTEND_URL);
    expect(receipt.headersHash).toMatch(/^[a-f0-9]{64}$/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test.each([
  ["compiled public media mismatch", { media: "https://wrong.example.test" }],
  ["compiled CMS header mismatch", { cmsHost: "wrong.example.test" }],
  ["CMS API missing from connect-src", { cmsPolicy: "connect-src 'self'; media-src https://cms-api.example.test" }],
])("refuses to certify %s", (_, options) => {
  const root = artifact(options);
  try {
    expect(run(root, "--record").status).not.toBe(0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("requires an explicit verification target rather than trusting the receipt", () => {
  const root = artifact();
  try {
    expect(run(root, "--record").status).toBe(0);
    expect(run(root, undefined, { CMS_FRONTEND_URL: "" }).status).not.toBe(0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("rejects changed host headers even when browser chunks are unchanged", () => {
  const root = artifact();
  try {
    expect(run(root, "--record").status).toBe(0);
    const path = join(root, ".next/routes-manifest.json");
    writeFileSync(path, `${readFileSync(path, "utf8")}\n`);
    expect(run(root).status).not.toBe(0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("never certifies validation-only prerender output", () => {
  const root = artifact();
  try {
    expect(run(root, "--record", { CI_ALLOW_EMPTY_CMS_PRERENDER: "1" }).status).not.toBe(0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("does not echo malformed artifact metadata in diagnostics", () => {
  const root = artifact();
  try {
    writeFileSync(join(root, ".next/routes-manifest.json"), "ARTIFACT_PRIVATE_CANARY");
    const result = run(root, "--record");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("artifact metadata is not valid JSON");
    expect(result.stderr).not.toContain("ARTIFACT_PRIVATE_CANARY");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("cannot bypass the guard through a symlinked CLI entrypoint", () => {
  const root = artifact();
  try {
    const alias = join(root, "guard-alias.mjs");
    symlinkSync(guard, alias);
    const result = spawnSync(process.execPath, [alias, "--record"], {
      cwd: root,
      env: { ...process.env, ...selected, CMS_FRONTEND_URL: "" },
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("CMS_FRONTEND_URL");
  } finally { rmSync(root, { recursive: true, force: true }); }
});
