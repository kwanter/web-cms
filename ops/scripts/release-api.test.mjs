// Run with node --conditions=react-server --test ops/scripts/release-api.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { recordAttempt } from "../../frontend/scripts/build-ledger.mjs";
import { verifyReleaseApi } from "../../frontend/scripts/check-release-api.mjs";

const fixture = {
  NODE_ENV: "production",
  FRONTEND_URL: "https://public.example.test",
  CMS_FRONTEND_URL: "https://cms.example.test",
  NEXT_PUBLIC_BACKEND_API_BASE_URL: "https://cms-api.example.test/api/v1",
  NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL: "https://api.public.example.test",
  PRODUCTION_API_URL: "https://api.public.example.test/api/v1/public",
  BACKEND_API_BASE_URL: "https://api.public.example.test/api/v1/public",
  BACKEND_API_KEY_ID: "build-v1",
  BACKEND_API_SHARED_SECRET: "a".repeat(64),
  BACKEND_API_BUILD_SHARED_SECRET: "b".repeat(64),
};

test("preflight uses the build transport and never exposes a rejected response", async (t) => {
  const saved = process.env;
  process.env = { ...fixture };
  t.after(() => { process.env = saved; });
  const codes = [200, 401, 403, 200];
  const requests = [];
  t.mock.method(https, "request", (url, options, respond) => {
    requests.push({ url: url.href, options });
    const req = new EventEmitter();
    req.end = () => {
      const res = new EventEmitter();
      res.statusCode = codes.shift();
      res.headers = { "content-type": "application/json" };
      respond(res);
      const body = requests.length === 4 ? { detail: "private fixture" } : {
        settings: {}, navigation: { header: [], footer: [] }, detail: "private fixture",
      };
      res.emit("data", Buffer.from(JSON.stringify(body)));
      res.emit("end");
    };
    return req;
  });
  await verifyReleaseApi();
  assert.equal(requests[0].url, fixture.PRODUCTION_API_URL + "/chrome");
  assert.equal(requests[0].options.method, "GET");
  assert.equal(requests[0].options.headers["X-API-Key-Id"], "build-v1");
  assert.ok(requests[0].options.headers["X-API-Signature"]);
  for (const status of [401, 403]) {
    await assert.rejects(verifyReleaseApi(), (error) => {
      assert.match(error.message, new RegExp(String(status)));
      assert.doesNotMatch(error.message, /private fixture|[ab]{64}/);
      return true;
    });
  }
  await assert.rejects(verifyReleaseApi(), /response contract/);
  process.env.BACKEND_API_BASE_URL = "https://wrong.example.test/api/v1/public";
  await assert.rejects(verifyReleaseApi(), /origin|base/i);
  process.env.BACKEND_API_BASE_URL = fixture.BACKEND_API_BASE_URL;
  process.env.BACKEND_API_KEY_ID = "runtime";
  await assert.rejects(verifyReleaseApi(), /build-v1/);
  assert.equal(requests.length, 4);
});

test("attempt budgets and unreadable observations block another build", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ledger-limit-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = join(root, "attempts.ndjson");
  const ledger = join(import.meta.dirname, "../../frontend/scripts/build-ledger.mjs");
  const retry = (extra) => spawnSync(process.execPath, [ledger, "--retryable"], {
    env: { BUILD_LEDGER_PATH: path, ...extra }, encoding: "utf8",
  });
  recordAttempt({ path: "/chrome", status: "error", statusCode: 503 }, path);
  assert.equal(retry({ BUILD_BUDGET_TOTAL: "1" }).status, 1);
  assert.equal(retry({ BUILD_BUDGET_PER_MINUTE: "1" }).status, 1);
  appendFileSync(path, "invalid record\n");
  assert.notEqual(retry({}).status, 0);
});

test("only unresolved temporary CMS failures justify another build", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ledger-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ledger = join(import.meta.dirname, "../../frontend/scripts/build-ledger.mjs");
  for (const [i, [codes, retry]] of [
    [[], false], [[200], false], [[401], false], [[403], false],
    [[503, 401], false], [[401, 503], false], [[503, 200], false],
    [[503], true], [[429], true], [[522], true], [["transport"], true], [[400], false],
  ].entries()) {
    const path = join(root, String(i));
    for (const code of codes) {
      recordAttempt({
        path: "/chrome", status: code === 200 ? "success" : "error",
        ...(code === "transport" ? {errorName: "ApiTransportError"} : {statusCode: code}),
      }, path);
    }
    const result = spawnSync(process.execPath, [ledger, "--retryable"], {
      env: { BUILD_LEDGER_PATH: path }, encoding: "utf8",
    });
    assert.equal(result.status, retry ? 0 : 1, JSON.stringify(codes) + result.stderr);
  }
});
