#!/usr/bin/env node
// Inspect compiled URL arguments without evaluating JavaScript from an artifact.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import nextEnv from "@next/env";

import { normalizeBase, normalizeOrigin, readReleaseOrigins } from "./release-origins.mjs";

export { normalizeBase } from "./release-origins.mjs";

const require = createRequire(import.meta.url);
const { parse } = require("next/dist/compiled/acorn");
const isFunction = (node) => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type);

function* nodes(node, skipFunctions = false) {
  if (!node || typeof node.type !== "string") return;
  yield node;
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === "string" && !(skipFunctions && isFunction(child))) {
        yield* nodes(child, skipFunctions);
      }
    }
  }
}

function compiledBases(code, key, normalize) {
  if (!code.includes(key)) return [];
  let tree;
  try { tree = parse(code, { ecmaVersion: "latest", sourceType: "module" }); }
  catch { throw new Error("compiled browser JavaScript cannot be parsed"); }
  const bases = [];
  for (const fn of nodes(tree)) {
    if (!isFunction(fn)) continue;
    const body = [...nodes(fn.body, true)];
    const calls = body.filter((node) => node.type === "CallExpression" &&
      node.arguments.length === 2 && node.arguments[1].value === key);
    if (calls.length === 0) continue;
    if (calls.length !== 1) throw new Error("unrecognized compiled browser URL resolver");
    let argument = calls[0].arguments[0];
    if (argument.type === "Identifier") {
      const name = argument.name;
      const declarations = body.filter((node) => node.type === "VariableDeclarator" && node.id.name === name);
      if (declarations.length !== 1 || body.some((node) =>
        (node.type === "AssignmentExpression" && node.left.name === name) ||
        (node.type === "UpdateExpression" && node.argument.name === name))) {
        throw new Error("ambiguous compiled browser URL value");
      }
      argument = declarations[0].init;
    }
    if (argument?.type !== "Literal" || typeof argument.value !== "string") {
      throw new Error("compiled browser URL is missing or not a fixed build-time value");
    }
    bases.push(normalize(argument.value));
  }
  return bases;
}

function inspectStatic(directory, selected, prefix = "", result = { files: {}, adminResolvers: 0, mediaResolvers: 0 }) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = prefix + entry.name;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) inspectStatic(path, selected, `${relative}/`, result);
    else if (entry.isFile()) {
      const bytes = readFileSync(path);
      result.files[relative] = createHash("sha256").update(bytes).digest("hex");
      if (!entry.name.endsWith(".js")) continue;
      for (const [key, expected, normalize, count] of [
        ["NEXT_PUBLIC_BACKEND_API_BASE_URL", selected.base, normalizeBase, "adminResolvers"],
        ["NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", selected.publicMediaOrigin, (raw) => normalizeOrigin(raw, "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL"), "mediaResolvers"],
      ]) {
        for (const base of compiledBases(bytes.toString("utf8"), key, normalize)) {
          if (base !== expected) throw new Error("compiled browser URL differs from the selected target");
          result[count]++;
        }
      }
    } else throw new Error("browser static artifact contains a non-regular entry");
  }
  return result;
}

function parseMetadata(bytes) {
  try { return JSON.parse(bytes); }
  catch { throw new Error("artifact metadata is not valid JSON"); }
}

function connectSources(policy) {
  return (policy.split(";").map((part) => part.trim().split(/\s+/)).find(([name]) => name === "connect-src") || []).slice(1);
}

function inspectHeaders(root, selected) {
  const bytes = readFileSync(join(root, ".next/routes-manifest.json"));
  const manifest = parseMetadata(bytes);
  if (!Array.isArray(manifest.headers)) throw new Error("serialized host headers are missing");
  const adminOrigin = new URL(selected.base).origin;
  for (const [role, origin] of [["public", selected.publicFrontendOrigin], ["cms", selected.cmsFrontendOrigin]]) {
    const host = new URL(origin).hostname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // The host condition may be an exact escaped host or a regex alternation
    // grouping the canonical host with configured aliases (e.g. staging rehearsal).
    const hostMatches = (pattern) => {
      if (pattern === host) return true;
      const alternation = pattern.match(/^\(\?:(.+)\)$/);
      return Boolean(alternation && alternation[1].split("|").includes(host));
    };
    const rules = manifest.headers.filter((rule) => rule.has?.some((condition) => condition.type === "host" && hostMatches(condition.value)));
    const policies = rules.flatMap((rule) => rule.headers || []).filter((header) => header.key.toLowerCase() === "content-security-policy");
    if (!rules.some((rule) => rule.source === "/:path*") || policies.length === 0) {
      throw new Error(`compiled ${role} host headers differ from the selected target`);
    }
    for (const { value } of policies) {
      const connect = connectSources(value);
      if (value.includes("'unsafe-eval'") || (role === "public" && connect.includes(adminOrigin))
        || (role === "cms" && (value.includes("gtranslate.net") || value.includes("translate-pa.googleapis.com")))) {
        throw new Error("compiled host headers violate the release trust boundary");
      }
    }
    if (role === "cms" && !policies.some(({ value }) => connectSources(value).includes(adminOrigin))) {
      throw new Error("compiled CMS API trust does not match the selected target");
    }
  }
  return createHash("sha256").update(bytes).digest("hex");
}

function main() {
  const mode = process.argv[2];
  const root = resolve(mode?.startsWith("--") ? "." : (mode || "."));
  const receiptPath = join(root, ".next/browser-artifact.json");

  try {
    if (mode === "--invalidate") {
      rmSync(receiptPath, { force: true });
    } else {
      if (mode?.startsWith("--") && mode !== "--record") throw new Error("unknown mode");
      if (mode === "--record") {
        rmSync(receiptPath, { force: true });
        nextEnv.loadEnvConfig(root, false);
        if (process.env.CI_ALLOW_EMPTY_CMS_PRERENDER === "1") {
          throw new Error("validation-only prerender output cannot receive a production browser receipt");
        }
      }
      const selected = readReleaseOrigins(process.env);
      const buildId = readFileSync(join(root, ".next/BUILD_ID"), "utf8").trim();
      if (!buildId) throw new Error("browser artifact has no build ID");
      const inspected = inspectStatic(join(root, ".next/static"), selected);
      if (!inspected.adminResolvers || !inspected.mediaResolvers) throw new Error("compiled browser API or media URL resolver is missing");
      const headersHash = inspectHeaders(root, selected);
      const receipt = { version: 2, mode: "production", buildId, ...selected, headersHash, files: inspected.files };
      if (mode === "--record") {
        writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
      } else {
        const recorded = parseMetadata(readFileSync(receiptPath, "utf8"));
        if (recorded.version !== 2 || recorded.mode !== "production" || recorded.buildId !== buildId ||
            recorded.headersHash !== headersHash || Object.entries(selected).some(([key, value]) => recorded[key] !== value) ||
            JSON.stringify(recorded.files) !== JSON.stringify(receipt.files)) {
          throw new Error("browser build receipt is missing, stale, or not from a production build");
        }
      }
      console.log(`[browser-artifact] OK: ${inspected.adminResolvers} admin and ${inspected.mediaResolvers} media resolver(s); split origins verified`);
    }
  } catch (error) {
    // Do not print source bytes or environment values on failure.
    console.error(`[browser-artifact] FAIL: ${error.code || error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
