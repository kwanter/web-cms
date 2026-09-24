#!/usr/bin/env node
// Inspect compiled URL arguments without evaluating JavaScript from an artifact.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import nextEnv from "@next/env";

const require = createRequire(import.meta.url);
const { parse } = require("next/dist/compiled/acorn");
const key = "NEXT_PUBLIC_BACKEND_API_BASE_URL";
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

/**
 * Loopback detection must also cover IPv4-mapped IPv6 hosts: WHATWG URL
 * normalizes `[::ffff:127.0.0.1]` to `[::ffff:7f00:1]`, which the plain
 * dotted-quad pattern would miss.
 */
function isLoopbackHostname(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (/^(localhost\.?|127\..*|0\.0\.0\.0|::1)$/.test(host)) return true;
  if (!host.startsWith("::ffff:")) return false;

  const mapped = host.slice("::ffff:".length);
  let bytes;
  if (mapped.includes(".")) {
    bytes = mapped.split(".").map((part) => Number(part));
  } else {
    const groups = mapped.split(":");
    if (groups.length !== 2) return false;
    const high = Number.parseInt(groups[0], 16);
    const low = Number.parseInt(groups[1], 16);
    if (Number.isNaN(high) || Number.isNaN(low)) return false;
    bytes = [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
  }

  if (bytes.length !== 4 || bytes.some((byte) => Number.isNaN(byte))) return false;

  return bytes[0] === 127 || (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0);
}

export function normalizeBase(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      isLoopbackHostname(url.hostname) ||
      !url.pathname.replace(/\/+$/, "").endsWith("/api/v1")) {
    throw new Error("expected an HTTPS browser API base ending in /api/v1 on a non-loopback host");
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

function compiledBases(code) {
  if (!code.includes("is the browser/admin base")) return [];
  const tree = parse(code, { ecmaVersion: "latest", sourceType: "module" });
  const bases = [];
  for (const fn of nodes(tree)) {
    if (!isFunction(fn)) continue;
    const body = [...nodes(fn.body, true)];
    if (!body.some((node) =>
      (node.type === "TemplateElement" ? node.value.cooked : node.value)
        ?.includes?.("is the browser/admin base"))) continue;
    const calls = body.filter((node) => node.type === "CallExpression" &&
      node.arguments.length === 2 && node.arguments[1].value === key);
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
    bases.push(normalizeBase(argument.value));
  }
  return bases;
}

function inspectStatic(directory, expected, prefix = "", result = { files: {}, resolvers: 0 }) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = prefix + entry.name;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) inspectStatic(path, expected, `${relative}/`, result);
    else if (entry.isFile()) {
      const bytes = readFileSync(path);
      result.files[relative] = createHash("sha256").update(bytes).digest("hex");
      if (!entry.name.endsWith(".js")) continue;
      for (const base of compiledBases(bytes.toString("utf8"))) {
        if (base !== expected) throw new Error("compiled browser API base differs from the selected target");
        result.resolvers++;
      }
    } else throw new Error("browser static artifact contains a non-regular entry");
  }
  return result;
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
      const base = normalizeBase(process.env[key]);
      const buildId = readFileSync(join(root, ".next/BUILD_ID"), "utf8").trim();
      if (!buildId) throw new Error("browser artifact has no build ID");
      const inspected = inspectStatic(join(root, ".next/static"), base);
      if (!inspected.resolvers) throw new Error("compiled browser URL resolver is missing");
      const receipt = { version: 1, mode: "production", buildId, base, files: inspected.files };
      if (mode === "--record") {
        writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
      } else {
        const recorded = JSON.parse(readFileSync(receiptPath, "utf8"));
        if (recorded.version !== 1 || recorded.mode !== "production" || recorded.buildId !== buildId ||
            recorded.base !== base || JSON.stringify(recorded.files) !== JSON.stringify(receipt.files)) {
          throw new Error("browser build receipt is missing, stale, or not from a production build");
        }
      }
      console.log(`[browser-artifact] OK: ${inspected.resolvers} compiled resolver(s), ${base}`);
    }
  } catch (error) {
    // Do not print source bytes or environment values on failure.
    console.error(`[browser-artifact] FAIL: ${error.code || error.message}`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
