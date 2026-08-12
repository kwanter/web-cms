#!/usr/bin/env node
/**
 * Extracted-package secret scanner.
 *
 * Scans .next/static, .next/server, standalone output, and the final
 * cPanel tar/zip for leaked secret values. Checks raw, base64, and
 * percent-encoded variants.
 *
 * IMPORTANT: This script NEVER prints the secret patterns or matched bytes
 * to stdout/stderr. Only the count and file paths are reported.
 *
 * Exit codes:
 *   0 — no secrets found
 *   1 — secrets detected (build must abort)
 *   2 — usage/configuration error
 *
 * Usage:
 *   node scripts/scan-secrets.mjs [--package <path-to-tar-or-zip>]
 *
 * Environment variables read for secret values:
 *   BACKEND_API_SHARED_SECRET
 *   BACKEND_API_BUILD_SHARED_SECRET
 *   SCAN_EXTRA_SECRETS (comma-separated additional values to scan for)
 */

import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCAN_DIRS = [
  ".next/static",
  ".next/server",
  ".next/standalone",
];

/** Maximum file size to scan (skip large binary blobs). */
const MAX_FILE_SIZE_BYTES = 10_000_000; // 10 MB

/**
 * Collect secret values from environment. Returns de-duplicated non-empty
 * values. Never logs or prints these.
 */
function collectSecrets() {
  const secrets = new Set();

  const envKeys = [
    "BACKEND_API_SHARED_SECRET",
    "BACKEND_API_BUILD_SHARED_SECRET",
  ];

  const SYNTHETIC_CANARIES = new Set([
    "ci-build-placeholder-not-a-real-secret",
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  ]);

  for (const key of envKeys) {
    const val = process.env[key];
    if (val && val.trim() && !SYNTHETIC_CANARIES.has(val.trim())) {
      secrets.add(val.trim());
    }
  }

  const extra = process.env.SCAN_EXTRA_SECRETS;
  if (extra) {
    for (const s of extra.split(",")) {
      if (s.trim()) secrets.add(s.trim());
    }
  }

  return [...secrets];
}

/**
 * Derive encoded variants of a secret value.
 * Returns an array of Buffer patterns to search for.
 */
function derivePatterns(secret) {
  const patterns = [];

  // Raw UTF-8
  patterns.push(Buffer.from(secret, "utf8"));

  // Base64-encoded
  const b64 = Buffer.from(secret, "utf8").toString("base64");
  if (b64 !== secret) {
    patterns.push(Buffer.from(b64, "utf8"));
  }

  // URL/percent-encoded (covers %XX variants)
  const pctEncoded = encodeURIComponent(secret);
  if (pctEncoded !== secret) {
    patterns.push(Buffer.from(pctEncoded, "utf8"));
  }

  return patterns;
}

/**
 * Recursively collect file paths under a directory.
 */
function walkDir(dir) {
  const files = [];
  if (!existsSync(dir)) return files;

  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDir(fullPath));
    } else if (entry.isFile()) {
      const stat = statSync(fullPath);
      if (stat.size <= MAX_FILE_SIZE_BYTES) {
        files.push(fullPath);
      }
    }
  }
  return files;
}

/**
 * Scan a single file for any of the given patterns.
 * Returns true if a match is found. Never prints the matched content.
 */
function scanFile(filePath, patterns) {
  let content;
  try {
    content = readFileSync(filePath);
  } catch {
    return false;
  }

  for (const pattern of patterns) {
    if (content.includes(pattern)) {
      return true;
    }
  }
  return false;
}

/**
 * Scan a directory tree for secret patterns.
 * Returns array of file paths that contain matches.
 */
function scanDirectory(baseDir, patterns) {
  const matches = [];
  const files = walkDir(baseDir);

  for (const file of files) {
    if (scanFile(file, patterns)) {
      matches.push(file);
    }
  }

  return matches;
}

/**
 * Extract and scan a tar.gz or zip package.
 * Uses a temporary directory, scans, then cleans up.
 */
function scanPackage(packagePath, patterns) {
  if (!existsSync(packagePath)) {
    console.error(`[scan-secrets] Package not found: ${packagePath}`);
    process.exit(2);
  }

  const tmpDir = mkdtempSync(join(tmpdir(), "scan-secrets-"));
  try {
    if (packagePath.endsWith(".tar.gz") || packagePath.endsWith(".tgz")) {
      execSync(`tar xzf "${packagePath}" -C "${tmpDir}"`, { stdio: "pipe" });
    } else if (packagePath.endsWith(".zip")) {
      execSync(`unzip -q "${packagePath}" -d "${tmpDir}"`, { stdio: "pipe" });
    } else {
      console.error("[scan-secrets] Unsupported package format (expected .tar.gz or .zip)");
      process.exit(2);
    }

    return scanDirectory(tmpDir, patterns);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ── Main ──────────────────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);
  let packagePath = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--package" && args[i + 1]) {
      packagePath = resolve(args[i + 1]);
      i++;
    }
  }

  const secrets = collectSecrets();
  if (secrets.length === 0) {
    console.error("[scan-secrets] No real secrets configured in environment. Cannot verify build output is leak-free.");
    console.error("[scan-secrets] Set BACKEND_API_SHARED_SECRET and BACKEND_API_BUILD_SHARED_SECRET before building.");
    process.exit(1);
  }

  // Build all patterns (raw + encoded variants) without printing them.
  const patterns = [];
  for (const secret of secrets) {
    patterns.push(...derivePatterns(secret));
  }

  console.log(`[scan-secrets] Scanning for ${secrets.length} secret(s) (${patterns.length} pattern variants)`);

  let totalMatches = 0;

  // Scan build output directories
  for (const dir of SCAN_DIRS) {
    if (!existsSync(dir)) {
      console.log(`[scan-secrets] Skipping ${dir} (not found)`);
      continue;
    }

    const matches = scanDirectory(dir, patterns);
    if (matches.length > 0) {
      console.error(`[scan-secrets] LEAKED: ${matches.length} file(s) in ${dir} contain secret material`);
      for (const m of matches) {
        // Print path only, never content
        console.error(`  - ${m}`);
      }
      totalMatches += matches.length;
    } else {
      console.log(`[scan-secrets] OK: ${dir} clean`);
    }
  }

  // Scan extracted package if provided
  if (packagePath) {
    console.log(`[scan-secrets] Scanning extracted package: ${packagePath}`);
    const matches = scanPackage(packagePath, patterns);
    if (matches.length > 0) {
      console.error(`[scan-secrets] LEAKED: ${matches.length} file(s) in package contain secret material`);
      // Print relative paths only
      for (const m of matches) {
        console.error(`  - ${m.replace(/.*scan-secrets-[^/]+\//, "")}`);
      }
      totalMatches += matches.length;
    } else {
      console.log(`[scan-secrets] OK: package clean`);
    }
  }

  if (totalMatches > 0) {
    console.error(`\n[scan-secrets] FAILED: ${totalMatches} file(s) contain leaked secrets. Build aborted.`);
    process.exit(1);
  }

  console.log("[scan-secrets] PASSED: No secret leakage detected.");
}

main();
