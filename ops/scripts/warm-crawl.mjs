// Warm the public site after a frontend deploy or a cache purge so the first
// real visitor does not pay for the cold render.
//
// Warms the first page of every public section and every detail page it links to.
// Listing pages beyond page 1 are left to normal traffic.
//
//   node ops/scripts/warm-crawl.mjs
//   ONLY=/berita,/pengumuman node ops/scripts/warm-crawl.mjs
//   CMS_BASE_URL=http://localhost:3000 node ops/scripts/warm-crawl.mjs
//
// Reads public pages only. Two requests at a time, to stay under what a single
// backend PHP worker can serve.

const BASE = (process.env.CMS_BASE_URL ?? "https://new.pn-tanahgrogot.go.id").replace(/\/$/, "");

const SECTIONS = [
  "berita",
  "pengumuman",
  "kegiatan",
  "relaas",
  "jadwal-sidang",
  "galeri",
  "prestasi",
  "ucapan",
  "artikel",
  "lelang",
  "liputan",
];

const withLeadingSlash = (path) => `/${path.trim().replace(/^\/+/, "")}`;

const seeds = process.env.ONLY
  ? process.env.ONLY.split(",").map(withLeadingSlash)
  : ["/", ...SECTIONS.map(withLeadingSlash), "/maklumat-pelayanan", "/aplikasi", "/survei", "/status", "/statistik-perkara"];

const detailPattern = new RegExp(
  `href="(\\/(?:${[...SECTIONS, "halaman"].join("|")})\\/[^"#?]+)"`,
  "g",
);

const seen = new Set(seeds);
const queue = [...seeds];
const results = [];

async function hit(path) {
  const started = Date.now();
  try {
    const res = await fetch(`${BASE}${path}`, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
    const body = await res.text();
    results.push([path, res.status, Date.now() - started]);
    if (res.status === 200) {
      for (const match of body.matchAll(detailPattern)) {
        if (!seen.has(match[1])) {
          seen.add(match[1]);
          queue.push(match[1]);
        }
      }
    }
  } catch (error) {
    results.push([path, error?.name ?? "error", Date.now() - started]);
  }
}

while (queue.length > 0) {
  const batch = queue.splice(0, 2);
  await Promise.all(batch.map(hit));
}

const failed = results.filter(([, status]) => status !== 200);
const slowest = results.reduce((max, [, , ms]) => Math.max(max, ms), 0);

console.log(`pages ${results.length}, failed ${failed.length}, slowest ${slowest} ms`);
for (const row of failed.slice(0, 20)) {
  console.log("FAILED", ...row);
}

process.exit(failed.length > 0 ? 1 : 0);
