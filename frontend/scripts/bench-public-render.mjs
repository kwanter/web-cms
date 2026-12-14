// Node 22.18+ or 24+ with native TypeScript. Run each mode in a fresh process:
// node --expose-gc scripts/bench-public-render.mjs <mode> <homepage fetch-cache file>
// node scripts/bench-public-render.mjs check-404 .next
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const [, , mode, input] = process.argv;
assert(input, "Expected full, hero, full-json, hero-json, home or check-404 and a local path");
if (mode === "check-404") {
  // Webpack lists other routes in the manifest too. Check only modules shipped in 404 scripts.
  const app = join(input, "server/app");
  const html = readFileSync(join(app, "_not-found.html"), "utf8");
  const manifest = readFileSync(join(app, "_not-found/page_client-reference-manifest.js"), "utf8");
  const { clientModules } = JSON.parse(manifest.slice(manifest.indexOf("]={") + 2, manifest.lastIndexOf("}") + 1));
  const loaded = new Set();
  for (const [, file] of html.matchAll(/<script[^>]*?src="\/_next\/(static\/chunks\/[\w()/-]+\.js)"/g)) {
    const source = readFileSync(join(input, file), "utf8");
    for (const [, id] of source.matchAll(/[,{](\d+):\(/g)) loaded.add(id);
  }
  const screens = Object.entries(clientModules)
    .filter(([path, mod]) => path.endsWith("-screen.tsx") && loaded.has(String(mod.id)))
    .map(([path]) => path.split("/").at(-1));
  assert.deepEqual(screens, ["not-found-screen.tsx"], "Unexpected screens in the 404 webpack bundle");
  process.exit(0);
}

// Resolve the same TS imports as the app without starting a Next server.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith("./")) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const { mapHomeScreenData } = await import("../src/lib/cms-mappers/home.ts");
const { mapHeroSection, mapSurveySidebar } = await import("../src/lib/cms-mappers/home-sections.ts");
const { extractRecordLinks, extractVisitorStats } = await import("../src/lib/public-supporting.ts");
const body = JSON.parse(readFileSync(input, "utf8")).data.body;
const payload = JSON.parse(body);
assert(Array.isArray(payload.hero?.quick_links), "Expected a homepage fetch-cache entry");
assert(["full", "hero", "full-json", "hero-json", "home"].includes(mode), "Unknown mode");
const parse = mode.endsWith("-json");
const useHero = mode.startsWith("hero");

function sample() {
  if (mode === "home") return mapHomeScreenData(payload);
  const page = parse ? JSON.parse(body) : payload;
  const { heroImage, applicationSlides } = useHero
    ? mapHeroSection(page, { applicationSlideLimit: "all" })
    : mapHomeScreenData(page);
  const frame = { heroImage, applicationSlides };
  if (!parse) return frame;
  return {
    ...frame,
    surveys: mapSurveySidebar(page),
    settings: page.settings,
    official: extractRecordLinks(page.settings, "sidebar_links"),
    social: extractRecordLinks(page.settings, "social_links"),
    stats: extractVisitorStats(page.visitor_stats),
  };
}

const hash = (value) => createHash("sha256").update(value).digest("hex");
const output = JSON.stringify(sample());
for (let i = 0; i < 25; i++) sample();
global.gc?.();
const times = [];
const cpu = process.cpuUsage();
let last;
for (let i = 0; i < 250; i++) {
  const start = process.hrtime.bigint();
  last = sample();
  times.push(Number(process.hrtime.bigint() - start) / 1000);
}
const { user, system } = process.cpuUsage(cpu);
const peakKiB = process.resourceUsage().maxRSS;
assert(JSON.stringify(last) === output, "Non-deterministic mapper output");
times.sort((a, b) => a - b);
console.log(JSON.stringify({
  mode, inputHash: hash(body), outputHash: hash(output), samples: times.length,
  p50Us: times[124], p95Us: times[237], cpuUs: (user + system) / times.length,
  peakKiB, bytes: Buffer.byteLength(output), gzipBytes: gzipSync(output).length,
}));
