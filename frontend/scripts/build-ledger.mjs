#!/usr/bin/env node
/**
 * Cross-worker release build budget enforcement.
 *
 * Tracks signed build attempts via a shared ledger file and enforces:
 *   - 200 total signed attempts per release build
 *   - 240 attempts per rolling 60-second window
 *
 * The ledger is a newline-delimited JSON file written by the onAttempt
 * observer hook in the CMS transport. This module provides:
 *   - recordAttempt(observation) — append to the ledger
 *   - checkBudget() — validate current totals, throw on breach
 *   - createBudgetObserver() — combined observer for signedCmsRequestWithRetry
 *
 * Environment:
 *   BUILD_LEDGER_PATH — path to the shared ledger file (default: .next/build-ledger.ndjson)
 *   BUILD_BUDGET_TOTAL — total attempt cap (default: 200)
 *   BUILD_BUDGET_PER_MINUTE — rolling-minute cap (default: 240)
 *
 * Exit codes (when run directly):
 *   0 — budget OK
 *   1 — budget exceeded
 *   2 — configuration error
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_LEDGER_PATH = ".next/build-ledger.ndjson";
const DEFAULT_TOTAL_BUDGET = 200;
const DEFAULT_PER_MINUTE_BUDGET = 240;
const ROLLING_WINDOW_MS = 60_000;

/**
 * Resolve configuration from environment.
 */
function getConfig() {
  const ledgerPath = resolve(process.env.BUILD_LEDGER_PATH || DEFAULT_LEDGER_PATH);
  const totalBudget = parseInt(process.env.BUILD_BUDGET_TOTAL || String(DEFAULT_TOTAL_BUDGET), 10);
  const perMinuteBudget = parseInt(process.env.BUILD_BUDGET_PER_MINUTE || String(DEFAULT_PER_MINUTE_BUDGET), 10);

  if (!Number.isFinite(totalBudget) || totalBudget < 1) {
    throw new Error(`BUILD_BUDGET_TOTAL must be a positive integer, got: ${process.env.BUILD_BUDGET_TOTAL}`);
  }
  if (!Number.isFinite(perMinuteBudget) || perMinuteBudget < 1) {
    throw new Error(`BUILD_BUDGET_PER_MINUTE must be a positive integer, got: ${process.env.BUILD_BUDGET_PER_MINUTE}`);
  }

  return { ledgerPath, totalBudget, perMinuteBudget };
}

/**
 * Ensure ledger file exists (create parent dirs if needed).
 */
function ensureLedger(ledgerPath) {
  if (!existsSync(ledgerPath)) {
    mkdirSync(dirname(ledgerPath), { recursive: true });
    writeFileSync(ledgerPath, "", "utf8");
  }
}

/**
 * Read all ledger entries. Each line is a JSON object with at minimum a
 * `recordedAt` (ISO timestamp) field.
 */
function readLedger(ledgerPath) {
  if (!existsSync(ledgerPath)) return [];

  const content = readFileSync(ledgerPath, "utf8").trim();
  if (!content) return [];

  const entries = [];
  for (const line of content.split("\n")) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      throw new Error("Invalid build ledger record. Request counts cannot be verified.");
    }
  }
  return entries;
}

/**
 * Record a single attempt observation to the ledger.
 * Called by the onAttempt observer hook.
 */
export function recordAttempt(observation, ledgerPath) {
  const config = ledgerPath ? { ledgerPath } : getConfig();
  const path = config.ledgerPath;
  ensureLedger(path);

  const entry = {
    recordedAt: new Date().toISOString(),
    attempt: observation.attempt,
    method: observation.method,
    path: observation.path,
    credentialKind: observation.credentialKind,
    status: observation.status,
    statusCode: observation.statusCode,
    errorName: observation.errorName,
    elapsedMs: observation.elapsedMs,
    // Fingerprint for correlation, not a secret
    signatureFingerprint: observation.signatureFingerprint,
  };

  appendFileSync(path, JSON.stringify(entry) + "\n", "utf8");
}

/**
 * Budget violation error. Contains which limit was breached.
 */
export class BudgetExceededError extends Error {
  constructor(kind, current, limit) {
    super(
      kind === "total"
        ? `Release build budget exceeded: ${current} total attempts (limit: ${limit})`
        : `Release build rate limit exceeded: ${current} attempts in rolling minute (limit: ${limit})`
    );
    this.name = "BudgetExceededError";
    this.kind = kind;
    this.current = current;
    this.limit = limit;
  }
}

/**
 * Check current budget. Throws BudgetExceededError if either limit is breached.
 * Returns { total, recentMinute } counts.
 */
export function checkBudget(config) {
  const { ledgerPath, totalBudget, perMinuteBudget } = config || getConfig();
  const entries = readLedger(ledgerPath);
  const total = entries.length;

  if (total >= totalBudget) {
    throw new BudgetExceededError("total", total, totalBudget);
  }

  // Rolling minute window
  const now = Date.now();
  const windowStart = now - ROLLING_WINDOW_MS;
  const recentMinute = entries.filter((e) => {
    const ts = new Date(e.recordedAt).getTime();
    return ts >= windowStart;
  }).length;

  if (recentMinute >= perMinuteBudget) {
    throw new BudgetExceededError("per_minute", recentMinute, perMinuteBudget);
  }

  return { total, recentMinute };
}

/**
 * Create a budget-enforcing observer for the CMS transport onAttempt hook.
 *
 * Usage in next.config or build script:
 *   import { createBudgetObserver } from "./scripts/build-ledger.mjs";
 *   const observer = createBudgetObserver();
 *   // pass as onAttempt to signedCmsRequestWithRetry
 */
export function createBudgetObserver(overridePath) {
  const config = getConfig();
  if (overridePath) config.ledgerPath = resolve(overridePath);
  ensureLedger(config.ledgerPath);

  return (observation) => {
    // Record first, then check — ensures the current attempt is counted.
    recordAttempt(observation, config.ledgerPath);
    checkBudget(config);
  };
}

// ── CLI entry point ───────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);

  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node scripts/build-ledger.mjs [--status | --reset | --retryable]");
    console.log("  --status   Print current budget usage (default)");
    console.log("  --reset    Clear the ledger file");
    console.log("  --retryable    Allow another build only for unresolved transient failures");
    process.exit(0);
  }

  try {
    const config = getConfig();

    if (args.includes("--reset")) {
      ensureLedger(config.ledgerPath);
      writeFileSync(config.ledgerPath, "", "utf8");
      console.log(`[build-ledger] Ledger reset: ${config.ledgerPath}`);
      process.exit(0);
    }

    if (args.includes("--retryable")) {
      checkBudget(config);
      // A successful request clears a transient error on the same path.
      // Never retry an auth/configuration failure or a compiler-only failure.
      const pending = new Set();
      for (const entry of readLedger(config.ledgerPath)) {
        if (entry.status === "success") {
          pending.delete(entry.path);
        } else if (entry.errorName === "ApiTransportError" ||
          [408, 429, 500, 502, 503, 504, 522].includes(entry.statusCode)) {
          pending.add(entry.path);
        } else {
          process.exit(1);
        }
      }
      process.exit(pending.size ? 0 : 1);
    }

    // Default: check budget status
    ensureLedger(config.ledgerPath);
    const { total, recentMinute } = checkBudget(config);
    console.log(`[build-ledger] Budget status:`);
    console.log(`  Total attempts: ${total} / ${config.totalBudget}`);
    console.log(`  Rolling minute: ${recentMinute} / ${config.perMinuteBudget}`);
    console.log(`  Ledger: ${config.ledgerPath}`);
    process.exit(0);
  } catch (error) {
    if (error instanceof BudgetExceededError) {
      console.error(`[build-ledger] BUDGET EXCEEDED: ${error.message}`);
      process.exit(1);
    }
    console.error(`[build-ledger] ERROR: ${error.message}`);
    process.exit(2);
  }
}

// Run main only when executed directly (not imported)
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main();
}
