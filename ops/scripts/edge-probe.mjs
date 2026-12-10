// Signed probe for one public API endpoint: shows whether Cloudflare served it
// from the edge and which cache headers the origin sent.
//
//   API_SHARED_SECRET=... node ops/scripts/edge-probe.mjs [/api/v1/public/chrome]
//   CMS_API_URL=http://localhost:8000 overrides the API host.
//
// Signs the query-bound legacy form (timestamp.METHOD.path.canonicalQuery.bodyHash),
// the only form production accepts with API_LEGACY_QUERY_BINDING=on. Paths with
// a query string are refused instead of signed wrongly. Never prints the secret.

import crypto from "node:crypto";

const secret = process.env.API_SHARED_SECRET ?? "";
if (secret === "") {
  console.error("API_SHARED_SECRET is required");
  process.exit(2);
}

const path = process.argv[2] ?? "/api/v1/public/chrome";
// A protocol-relative or absolute argument would send the signed headers to
// another host. Only a path on the configured API host is allowed.
if (!/^\/[^/]/.test(path)) {
  console.error("Pass a path with one leading slash, for example /api/v1/public/chrome.");
  process.exit(2);
}
const url = new URL(path, process.env.CMS_API_URL ?? "https://api.pn-tanahgrogot.go.id");
if (url.search !== "") {
  console.error("Pass a path without a query string: this probe does not canonicalize queries.");
  process.exit(2);
}

const timestamp = Math.floor(Date.now() / 1000);
const bodyHash = crypto.createHash("sha256").update("").digest("hex");
const material = `${timestamp}.${"GET"}.${url.pathname}..${bodyHash}`;
const signature = crypto.createHmac("sha256", secret).update(material).digest("hex");

let res;
const started = Date.now();
try {
  res = await fetch(url, {
    headers: { "X-API-Timestamp": String(timestamp), "X-API-Signature": signature },
    signal: AbortSignal.timeout(30_000),
  });
} catch (error) {
  console.error(`probe failed: ${error?.name ?? "error"} ${error?.message ?? error}`);
  process.exit(1);
}

const body = await res.text();
const header = (name) => res.headers.get(name) ?? "-";

console.log(
  [
    new Date().toISOString(),
    `${res.status}`,
    `${Date.now() - started} ms`,
    `cf=${header("cf-cache-status")}`,
    `age=${header("age")}`,
    `bytes=${body.length}`,
  ].join(" "),
);
console.log(`cache-control: ${header("cache-control")}`);
console.log(`cloudflare-cdn-cache-control: ${header("cloudflare-cdn-cache-control")}`);

process.exit(res.ok ? 0 : 1);
