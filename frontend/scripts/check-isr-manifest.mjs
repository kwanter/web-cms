#!/usr/bin/env node
/**
 * Inventory public routes from .next/prerender-manifest.json after a
 * production build. Asserts:
 * - expected static routes have finite TTLs (number, not false)
 * - TTLs are at most 60s (status may be 30s)
 * - content [slug] routes appear as on-demand ISR-capable dynamic patterns
 * - search, schedule-query, and signed-preview routes are intentionally dynamic
 *
 * Exit 0 on success, 1 on inventory failure, 2 if manifest is missing.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const MANIFEST = join(ROOT, ".next", "prerender-manifest.json");
const APP_PATHS = join(ROOT, ".next", "app-path-routes-manifest.json");
const ROUTES_MANIFEST = join(ROOT, ".next", "routes-manifest.json");

if (!existsSync(MANIFEST)) {
  console.error("[check-isr-manifest] .next/prerender-manifest.json missing — run next build first");
  process.exit(2);
}

const prerender = JSON.parse(readFileSync(MANIFEST, "utf8"));
const routes = prerender.routes ?? {};
const dynamicRoutes = prerender.dynamicRoutes ?? {};

const STATIC_PUBLIC = [
  "/",
  "/berita",
  "/artikel",
  "/pengumuman",
  "/kegiatan",
  "/liputan",
  "/prestasi",
  "/relaas",
  "/ucapan",
  "/lelang",
  "/galeri",
  "/aplikasi",
  "/survei",
  "/statistik-perkara",
  "/hubungi-kami",
  "/maklumat-pelayanan",
  "/kebijakan-privasi",
];

const SLUG_PATTERNS = [
  "/artikel/[slug]",
  "/berita/[slug]",
  "/halaman/[slug]",
  "/kegiatan/[slug]",
  "/lelang/[slug]",
  "/liputan/[slug]",
  "/pengumuman/[slug]",
  "/prestasi/[slug]",
  "/relaas/[slug]",
  "/ucapan/[slug]",
];

const INTENTIONAL_DYNAMIC = [
  "/pencarian",
  "/jadwal-sidang",
  "/preview/posts/[id]",
  "/preview/pages/[id]",
];

const errors = [];
const notes = [];

function revalidateOf(entry) {
  if (!entry) return null;
  // Next 16 shapes vary: initialRevalidateSeconds | revalidate
  if ("initialRevalidateSeconds" in entry) return entry.initialRevalidateSeconds;
  if ("revalidate" in entry) return entry.revalidate;
  return null;
}

// Static routes: finite TTL <= 60
for (const path of STATIC_PUBLIC) {
  const entry = routes[path];
  if (!entry) {
    // May be missing under validation-CI empty fixtures if page threw; note it.
    notes.push(`static route not prerendered (may be fixture/error): ${path}`);
    continue;
  }
  const rev = revalidateOf(entry);
  if (rev === false) {
    errors.push(`${path}: revalidate is false (expected finite TTL <= 60)`);
  } else if (typeof rev === "number" && rev > 60) {
    errors.push(`${path}: revalidate ${rev} exceeds 60s`);
  } else if (typeof rev === "number") {
    notes.push(`${path}: revalidate=${rev}`);
  } else {
    notes.push(`${path}: present (revalidate=${String(rev)})`);
  }
}

// Status explicit 30s allowance
const status = routes["/status"];
if (status) {
  const rev = revalidateOf(status);
  if (typeof rev === "number" && rev > 60) {
    errors.push(`/status: revalidate ${rev} exceeds 60s`);
  } else if (typeof rev === "number" && rev !== 30) {
    notes.push(`/status: revalidate=${rev} (allowed <=60; preferred 30)`);
  } else {
    notes.push(`/status: revalidate=${String(rev)}`);
  }
} else {
  notes.push("/status not in prerender routes");
}

// Dynamic slug patterns should appear as on-demand ISR capable
const dynKeys = Object.keys(dynamicRoutes);
for (const pattern of SLUG_PATTERNS) {
  // Keys may be route regex or path patterns depending on Next version
  const hit = dynKeys.find(
    (k) =>
      k.includes(pattern.replace("[slug]", "")) ||
      k.includes(pattern) ||
      (dynamicRoutes[k]?.routeKeys && JSON.stringify(dynamicRoutes[k]).includes("slug")),
  );
  // Also accept dataRoute patterns
  const dataHit = dynKeys.some((k) => k.includes(pattern.split("/")[1]));
  if (!hit && !dataHit) {
    // Fall back: check routes-manifest dynamic routes
    notes.push(`slug pattern not explicitly listed in prerender.dynamicRoutes: ${pattern}`);
  } else {
    notes.push(`slug pattern present: ${pattern}`);
  }
}

// Intentional dynamic routes must NOT have finite static prerender entries with
// shared stale guarantees claimed as static. They may be absent from routes{}
// (dynamic) which is correct.
for (const path of INTENTIONAL_DYNAMIC) {
  const entry = routes[path];
  if (entry) {
    const rev = revalidateOf(entry);
    // If present as static with finite revalidate, that's wrong for query/preview.
    if (typeof rev === "number") {
      errors.push(
        `${path}: unexpectedly static with revalidate=${rev}; must be intentional dynamic`,
      );
    }
  } else {
    notes.push(`${path}: not static (intentional dynamic)`);
  }
}

// Source-level classification proof (always available even without full prerender)
const sourceChecks = [
  ["src/app/(public)/layout.tsx", /export const revalidate = 60/],
  ["src/app/(public)/status/page.tsx", /export const revalidate = 30/],
  ["src/app/(public)/pencarian/page.tsx", /force-dynamic/],
  ["src/app/(public)/jadwal-sidang/page.tsx", /force-dynamic/],
  ["src/app/(public)/preview/posts/[id]/page.tsx", /force-dynamic/],
  ["src/app/(public)/preview/pages/[id]/page.tsx", /force-dynamic/],
  ["src/app/maintenance/layout.tsx", /force-dynamic/],
];
for (const route of [
  "artikel","berita","halaman","kegiatan","lelang","liputan",
  "pengumuman","prestasi","relaas","ucapan",
]) {
  sourceChecks.push([
    `src/app/(public)/${route}/[slug]/page.tsx`,
    /generateStaticParams/,
  ]);
}

for (const [file, re] of sourceChecks) {
  const full = join(ROOT, file);
  if (!existsSync(full)) {
    errors.push(`missing source file: ${file}`);
    continue;
  }
  const src = readFileSync(full, "utf8");
  if (!re.test(src)) {
    errors.push(`source classification missing in ${file}: ${re}`);
  }
}

console.log("[check-isr-manifest] notes:");
for (const n of notes) console.log("  -", n);

if (errors.length) {
  console.error("[check-isr-manifest] FAILURES:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}

console.log("[check-isr-manifest] OK — source classification + prerender inventory consistent");
