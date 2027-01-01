// A cached homepage can start revalidation while Playwright is waiting for it.
// Keep these runtime reads on loopback, even after the build fixture expires.
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

if (process.env.CI_SMOKE_STANDALONE !== "1") throw new Error("Validation smoke only");

const navigation = { header: [], footer: [] };
const visitor_stats = { total: 0, today: 0, week: 0, month: 0, year: 0 };
const routes = new Map([
  ["/api/v1/health", { maintenance: false }],
  ["/api/v1/public/chrome", { settings: {}, navigation, visitor_stats }],
  ["/api/v1/public/homepage", {
    settings: {}, navigation: [], visitor_stats, latest_topics: {}, gallery: [], surveys: [],
    hero: { title: "", tagline: null, image: null, quick_links: [] },
    sidebar: { office_panels: [], innovation_banners: [], survey_links: [], ucapan: [], achievements: [] },
    statistics: { highlights: [] }, integrations: { rss_items: [], youtube_items: [], sipp_items: [] },
  }],
]);
const api = createServer((request, response) => {
  const body = request.method === "GET" && routes.get(request.url);
  response.writeHead(body ? 200 : 404, { "content-type": "application/json" });
  response.end(JSON.stringify(body || {}));
});
api.listen(0, "127.0.0.1");
await once(api, "listening");
process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${api.address().port}/api/v1/public`;
process.env.BACKEND_API_KEY_ID = "runtime";
process.env.BACKEND_API_SHARED_SECRET = randomBytes(32).toString("hex");
await import("../.next/standalone/server.js");
