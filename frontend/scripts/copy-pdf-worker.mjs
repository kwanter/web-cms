/**
 * Copies the pdf.js worker from node_modules into public/ so pdf.js can
 * load it same-origin (GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js").
 * Runs as part of every production build (see package.json build scripts).
 *
 * KL-002: the worker is served from a `.js` filename — production hosts
 * deliver `.mjs` as `application/octet-stream`, which fails the strict MIME
 * check browsers apply to module scripts. The bytes are unchanged; only the
 * extension differs. `next.config.ts` pins the response Content-Type so the
 * MIME never depends on host defaults.
 */
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const workerPath = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs");

mkdirSync("public", { recursive: true });
copyFileSync(workerPath, "public/pdf.worker.min.js");

// The previous `.mjs` asset is no longer referenced by the viewer; remove it
// so stale working trees or extracted packages cannot ship two worker files.
if (existsSync("public/pdf.worker.min.mjs")) {
  rmSync("public/pdf.worker.min.mjs");
}

console.log("[copy-pdf-worker] public/pdf.worker.min.js updated");
