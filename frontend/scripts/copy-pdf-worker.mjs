/**
 * Copies the pdf.js worker from node_modules into public/ so pdf.js can
 * load it same-origin (GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs").
 * Runs as part of every production build (see package.json build scripts).
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const workerPath = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs");

mkdirSync("public", { recursive: true });
copyFileSync(workerPath, "public/pdf.worker.min.mjs");
console.log("[copy-pdf-worker] public/pdf.worker.min.mjs updated");
