// Regression tests for KL-002: the pdf.js worker must be shipped from a
// JavaScript-MIME path (.js) because production hosts serve `.mjs` as
// `application/octet-stream`, which fails the module-script MIME check.
// Run with: npx vitest run scripts/copy-pdf-worker.test.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

const scriptPath = resolve(dirname(fileURLToPath(import.meta.url)), "copy-pdf-worker.mjs");
const installedWorker = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
);

function runCopierInTemp() {
  const cwd = mkdtempSync(join(tmpdir(), "pdf-worker-copy-"));
  try {
    execFileSync(process.execPath, [scriptPath], { cwd, stdio: "pipe" });
  } catch (error) {
    rmSync(cwd, { recursive: true, force: true });
    throw error;
  }
  return cwd;
}

function cleanup(directory) {
  rmSync(directory, { recursive: true, force: true });
}

test("copier emits the worker at a .js path (KL-002: JavaScript MIME)", () => {
  const cwd = runCopierInTemp();
  try {
    expect(existsSync(join(cwd, "public", "pdf.worker.min.js"))).toBe(true);
  } finally {
    cleanup(cwd);
  }
});

test("copier removes a stale public/pdf.worker.min.mjs", () => {
  const cwd = mkdtempSync(join(tmpdir(), "pdf-worker-copy-"));
  try {
    mkdirSync(join(cwd, "public"), { recursive: true });
    writeFileSync(join(cwd, "public", "pdf.worker.min.mjs"), "stale worker bytes");

    execFileSync(process.execPath, [scriptPath], { cwd, stdio: "pipe" });

    expect(existsSync(join(cwd, "public", "pdf.worker.min.mjs"))).toBe(false);
  } finally {
    cleanup(cwd);
  }
});

test("emitted worker is byte-identical to the installed pdfjs-dist worker", () => {
  const cwd = runCopierInTemp();
  try {
    const workerPath = join(cwd, "public", "pdf.worker.min.js");
    expect(existsSync(workerPath)).toBe(true);

    const emitted = readFileSync(workerPath);
    const installed = readFileSync(installedWorker);
    expect(emitted.equals(installed)).toBe(true);
  } finally {
    cleanup(cwd);
  }
});
