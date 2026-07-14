#!/usr/bin/env node
/**
 * Assert production client static chunks do not contain the signed transport,
 * HMAC implementation, or server-secret lookup. Run after `next build`.
 *
 * Exit 0 on clean, 1 on violation, 2 if .next/static is missing.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const STATIC_DIR = join(ROOT, ".next", "static");

if (!existsSync(STATIC_DIR)) {
  console.error("[check-client-boundary] .next/static missing — run `next build` first");
  process.exit(2);
}

const FORBIDDEN = [
  // Node transport primitives that must never ship to the browser.
  { id: "node:http", re: /node:http/ },
  { id: "node:https", re: /node:https/ },
  { id: "node:crypto", re: /node:crypto/ },
  // HMAC / signed transport implementation markers.
  { id: "createHmac", re: /createHmac/ },
  { id: "X-API-Signature", re: /X-API-Signature/ },
  { id: "X-API-Timestamp", re: /X-API-Timestamp/ },
  // Server secret env lookup.
  { id: "BACKEND_API_SHARED_SECRET", re: /BACKEND_API_SHARED_SECRET/ },
  { id: "BACKEND_API_BUILD_SHARED_SECRET", re: /BACKEND_API_BUILD_SHARED_SECRET/ },
  { id: "BACKEND_API_KEY_ID", re: /BACKEND_API_KEY_ID/ },
  // server-only package marker (should be tree-shaken / never client-imported).
  { id: "server-only", re: /["']server-only["']/ },
];

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (/\.(js|mjs|cjs|map)$/.test(entry)) acc.push(full);
  }
  return acc;
}

const files = walk(STATIC_DIR);
const hits = [];

for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const rule of FORBIDDEN) {
    if (rule.re.test(text)) {
      hits.push({ file: file.slice(ROOT.length + 1), rule: rule.id });
    }
  }
}

if (hits.length) {
  console.error("[check-client-boundary] FORBIDDEN markers in client static chunks:");
  for (const h of hits) {
    console.error(`  ${h.rule}  in  ${h.file}`);
  }
  process.exit(1);
}

console.log(
  `[check-client-boundary] OK — scanned ${files.length} static files, no transport/HMAC/secret markers`,
);
