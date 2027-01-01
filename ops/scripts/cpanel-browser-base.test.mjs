#!/usr/bin/env node
// Run with: node --test ops/scripts/cpanel-browser-base.test.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(join(root, "frontend/package.json"));
const ts = require("typescript");
const { webpack } = require("next/dist/compiled/webpack/webpack");
const expectedBase = "https://cms-api.example.test/api/v1";
const selectedEnv = {
  FRONTEND_URL: "https://public.example.test",
  CMS_FRONTEND_URL: "https://cms.example.test",
  NEXT_PUBLIC_BACKEND_API_BASE_URL: expectedBase,
  NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL: "https://api.public.example.test",
  PRODUCTION_API_URL: "https://api.public.example.test/api/v1/public",
};
const version = readFileSync(join(root, "VERSION"), "utf8").trim();

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "cms-browser-package-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  cpSync(join(root, "ops"), join(directory, "ops"), { recursive: true });
  cpSync(join(root, "frontend/scripts"), join(directory, "frontend/scripts"), { recursive: true });
  cpSync(join(root, "frontend/package.json"), join(directory, "frontend/package.json"));
  symlinkSync(join(root, "frontend/node_modules"), join(directory, "frontend/node_modules"), "dir");
  // Read-only git metadata keeps the packager's commit lookup real.
  const gitDirectory = execFileSync("git", ["rev-parse", "--absolute-git-dir"], { cwd: root, encoding: "utf8" }).trim();
  write(join(directory, ".git"), `gitdir: ${gitDirectory}\n`);
  write(join(directory, "VERSION"), `${version}\n`);
  write(join(directory, "backend/bootstrap/cache/.gitignore"), "*\n");
  write(join(directory, "backend/artisan"), "<?php exit(0);\n");
  // Backend inventory hashing is outside the frontend rejection seam.
  write(join(directory, "ops/scripts/backend-inventory-digest.php"), "<?php echo hash('sha256', 'backend-fixture'), PHP_EOL;\n");
  write(join(directory, "frontend/.next/standalone/server.js"), "// Standalone presence fixture; not launched by these packaging tests.\n");
  write(join(directory, "frontend/.next/BUILD_ID"), "fixture-build\n");
  write(join(directory, "frontend/.next/standalone/.next/BUILD_ID"), "fixture-build\n");
  write(join(directory, "frontend/public/robots.txt"), "User-agent: *\nDisallow: /\n");
  return directory;
}

async function compileAuth(directory, base) {
  const source = join(directory, "compiled-source");
  for (const file of ["api-config", "cms-admin/core", "cms-admin/auth"]) {
    const input = readFileSync(join(root, `frontend/src/lib/${file}.ts`), "utf8");
    write(join(source, `${file}.js`), ts.transpileModule(input, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
    }).outputText);
  }
  const output = join(directory, "frontend/.next/static/chunks");
  write(join(source, "entry.js"), 'export * from "./cms-admin/auth.js"; export { resolveBrowserMediaUrl } from "./api-config.js";\n');
  await new Promise((resolveBuild, reject) => {
    const compiler = webpack({
      mode: "production",
      target: "web",
      entry: join(source, "entry.js"),
      output: { path: output, filename: "auth-client.js", library: { name: "PackageAuth", type: "var" } },
      resolve: { alias: { "@/lib": source } },
      // Keep fallback literals to prove that string presence is not behavior.
      optimization: { minimize: false },
      plugins: [new webpack.DefinePlugin({
        "process.env.NODE_ENV": JSON.stringify("production"),
        "process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL": JSON.stringify(base),
        "process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL": JSON.stringify(selectedEnv.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL),
      })],
    });
    compiler.run((error, stats) => {
      compiler.close((closeError) => {
        if (error || closeError) return reject(error || closeError);
        if (stats.hasErrors()) return reject(new Error(stats.toString({ all: false, errors: true })));
        resolveBuild();
      });
    });
  });
  const code = readFileSync(join(output, "auth-client.js"), "utf8");
  // Independent production-build receipt; validation still has to inspect code.
  const manifest = JSON.stringify({ headers: [
    { source: "/:path*", has: [{ type: "host", value: "public\\.example\\.test" }], headers: [{ key: "Content-Security-Policy", value: "connect-src 'self'" }] },
    { source: "/:path*", has: [{ type: "host", value: "cms\\.example\\.test" }], headers: [{ key: "Content-Security-Policy", value: `connect-src 'self' ${new URL(base).origin}` }] },
  ] });
  for (const next of ["frontend/.next", "frontend/.next/standalone/.next"]) {
    write(join(directory, next, "routes-manifest.json"), manifest);
  }
  write(join(directory, "frontend/.next/browser-artifact.json"), JSON.stringify({
    version: 2, mode: "production", buildId: "fixture-build", base,
    publicMediaOrigin: selectedEnv.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL,
    cmsFrontendOrigin: selectedEnv.CMS_FRONTEND_URL,
    publicFrontendOrigin: selectedEnv.FRONTEND_URL,
    headersHash: createHash("sha256").update(manifest).digest("hex"),
    files: { "chunks/auth-client.js": createHash("sha256").update(code).digest("hex") },
  }));
  const requests = [];
  const sandbox = {
    URL, Headers, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      requests.push({ url: String(url), credentials: options.credentials });
      return new Response(JSON.stringify({ user: null }), { status: 200 });
    },
  };
  // Only our locally compiled repository code executes; fetch never reaches a network.
  runInNewContext(code, sandbox, { timeout: 5000 });
  await sandbox.PackageAuth.getAuthUser();
  assert.equal(sandbox.PackageAuth.resolveBrowserMediaUrl("/storage/probe.png"), `${selectedEnv.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL}/storage/probe.png`);
  assert.deepEqual(requests, [{ url: `${base}/auth/user`, credentials: "include" }]);
  return code;
}

function packageFrontend(directory) {
  const result = spawnSync("bash", [join(directory, "ops/scripts/cpanel-package.sh"), version], {
    cwd: directory,
    env: { ...process.env, ...selectedEnv },
    encoding: "utf8",
    timeout: 60000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null, "packaging must finish without being killed");
  return result;
}

function splitFrontend(directory) {
  const source = join(root, "ops/scripts/cpanel-split-packages.py");
  const code = `import importlib.util, pathlib\ns=importlib.util.spec_from_file_location("split_package", ${JSON.stringify(source)})\nm=importlib.util.module_from_spec(s)\ns.loader.exec_module(m)\nm.PROJECT_ROOT=pathlib.Path(${JSON.stringify(directory)})\nm.BUILD_DIR=m.PROJECT_ROOT/".cpanel-split-build"\nm.package_frontend()\n`;
  const result = spawnSync("python3", ["-c", code], {
    cwd: directory, env: { ...process.env, ...selectedEnv }, encoding: "utf8", timeout: 60_000,
  });
  assert.ifError(result.error);
  return result;
}

function assertRejected(directory, result) {
  assert.notEqual(result.status, 0, "packager accepted an invalid compiled browser API base");
  assert.match(`${result.stdout}\n${result.stderr}`, /browser.*(?:base|artifact)|(?:base|artifact).*browser/i,
    "rejection must identify browser configuration, not unrelated fixture failures");
  for (const suffix of ["tar.gz", "zip", "tar.gz.sha256", "zip.sha256"]) {
    assert.equal(existsSync(join(directory, `web-cms-${version}.${suffix}`)), false,
      `invalid frontend must not publish ${suffix}`);
  }
}

test("packaging rejects compiled loopback despite a valid packaging environment", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, "http://localhost:8000/api/v1");
  assertRejected(directory, packageFrontend(directory));
});

test("packaging accepts the selected HTTPS target even with an unused localhost fallback", async (t) => {
  const directory = fixture(t);
  const code = await compileAuth(directory, expectedBase);
  assert.match(code, /http:\/\/localhost:8000/);
  write(join(directory, "backend/vendor/composer/autoload_static.php"),
    "<?php return [__DIR__ . '/..' . '/fixture/helpers.php'];\n");
  write(join(directory, "backend/vendor/fixture/helpers.php"), "<?php\n");
  const result = packageFrontend(directory);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  for (const suffix of ["tar.gz", "zip"]) {
    assert.ok(existsSync(join(directory, `web-cms-${version}.${suffix}`)));
  }
  const listing = execFileSync("tar", ["-tzf", join(directory, `web-cms-${version}.tar.gz`)], { encoding: "utf8" });
  assert.match(listing, /frontend\/\.next\/static\/chunks\/auth-client\.js/);
  const archive = join(directory, `web-cms-${version}.tar.gz`);
  const check = execFileSync("bash", [join(directory, "ops/scripts/cpanel-package.test.sh"), archive], {
    cwd: directory, env: { ...process.env, ...selectedEnv }, encoding: "utf8",
  });
  assert.match(check, /cpanel package closure tests OK/);
});

test("packaging never includes persisted Laravel file sessions", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, expectedBase);
  const session = "0123456789abcdefghijklmnopqrstuvwxyzABCD";
  write(join(directory, `backend/storage/framework/sessions/${session}`), "PRIVATE_SESSION_CANARY\n");
  write(join(directory, "backend/storage/framework/views/stale.php"), "PRIVATE_VIEW_CANARY\n");
  write(join(directory, "backend/storage/framework/cache/data/stale-cache"), "PRIVATE_CACHE_CANARY\n");
  const result = packageFrontend(directory);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const listing = execFileSync("tar", ["-tzf", join(directory, `web-cms-${version}.tar.gz`)], { encoding: "utf8" });
  assert.equal(listing.includes(`storage/framework/sessions/${session}`), false, "persisted sessions must never ship in an artifact");
  assert.equal(listing.includes("storage/framework/views/stale.php"), false);
  assert.equal(listing.includes("storage/framework/cache/data/stale-cache"), false);
  for (const path of ["sessions", "views", "cache/data"]) {
    assert.ok(listing.includes(`backend/storage/framework/${path}/`), `empty runtime directory must ship: ${path}`);
  }
});

test("packaging rejects a compiled HTTPS target different from the selected target", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, "https://wrong.example.test/api/v1");
  assertRejected(directory, packageFrontend(directory));
});

test("packaging never replaces the explicit target with a same-host receipt target", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, "https://cms-api.example.test:8443/api/v1");
  assertRejected(directory, packageFrontend(directory));
});

test("split frontend ZIP rejects a receipt for a different selected target", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, "https://cms-api.example.test:8443/api/v1");
  const result = splitFrontend(directory);
  assert.notEqual(result.status, 0, "split packager accepted a wrong-target receipt");
  assert.equal(existsSync(join(directory, "web-cms-frontend-cpanel.zip")), false);
});

test("split frontend ZIP carries its verified browser receipt", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, expectedBase);
  const result = splitFrontend(directory);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const listing = execFileSync("unzip", ["-Z1", join(directory, "web-cms-frontend-cpanel.zip")], { encoding: "utf8" });
  assert.match(listing, /\.next\/browser-artifact\.json/);
});

test("split frontend ZIP excludes dotenv variants copied by standalone tracing", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, expectedBase);
  write(join(directory, "frontend/.next/standalone/.env.production.local"), "PRIVATE_CANARY=not-for-an-archive\n");
  const result = splitFrontend(directory);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const listing = execFileSync("unzip", ["-Z1", join(directory, "web-cms-frontend-cpanel.zip")], { encoding: "utf8" });
  assert.doesNotMatch(listing, /(^|\/)\.env(?:\.|$)/m);
});

test("packaging rejects missing compiled browser configuration", (t) => {
  const directory = fixture(t);
  write(join(directory, "frontend/.next/static/chunks/unrelated.js"), "'No auth client';\n");
  assertRejected(directory, packageFrontend(directory));
});

test("packaging rejects a modified bundle with an old build receipt", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, expectedBase);
  const chunk = join(directory, "frontend/.next/static/chunks/auth-client.js");
  write(chunk, `${readFileSync(chunk, "utf8")}\n// changed after build\n`);
  assertRejected(directory, packageFrontend(directory));
});

test("packaging rejects a validation build even with a correct compiled target", async (t) => {
  const directory = fixture(t);
  await compileAuth(directory, expectedBase);
  const receipt = join(directory, "frontend/.next/browser-artifact.json");
  const record = JSON.parse(readFileSync(receipt, "utf8"));
  write(receipt, JSON.stringify({ ...record, mode: "validation" }));
  assertRejected(directory, packageFrontend(directory));
});

test("production dotenv guard rejects .env.local loopback and accepts explicit process override", (t) => {
  const directory = fixture(t);
  const frontend = join(directory, "frontend");
  write(join(frontend, ".env.production"), `NEXT_PUBLIC_BACKEND_API_BASE_URL=${expectedBase}\n`);
  write(join(frontend, ".env.local"), "NEXT_PUBLIC_BACKEND_API_BASE_URL=http://localhost:8000/api/v1\n");
  const env = { ...process.env, ...selectedEnv, NODE_ENV: "production" };
  delete env.NEXT_PUBLIC_BACKEND_API_BASE_URL;
  delete env.__NEXT_PROCESSED_ENV;
  for (const [override, status, pattern] of [
    [undefined, 1, /FAIL:.*NEXT_PUBLIC_BACKEND_API_BASE_URL.*\.env\.local/],
    [expectedBase, 0, /OK: https:\/\/cms-api\.example\.test\/api\/v1/],
  ]) {
    const result = spawnSync(process.execPath, [join(frontend, "scripts/check-browser-base.mjs")], {
      cwd: frontend,
      env: override ? { ...env, NEXT_PUBLIC_BACKEND_API_BASE_URL: override } : env,
      encoding: "utf8",
      timeout: 10000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, status, `${result.stdout}\n${result.stderr}`);
    assert.match(`${result.stdout}\n${result.stderr}`, pattern);
  }
});
