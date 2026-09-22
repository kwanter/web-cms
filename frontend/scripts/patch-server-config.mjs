// next 16.3.x writes a config snapshot into server.js that omits
// experimental.instantInsights, while base-server.js reads
// nextConfig.experimental.instantInsights.validationLevel unguarded at render
// time (first request crashes with "Cannot read properties of undefined
// (reading 'validationLevel')"). The fully normalized config lives in
// .next/required-server-files.json — the same file `next start` loads — so
// swap it in over the build-time snapshot. Run after every `next build`.
import fs from "node:fs";

const serverFile = new URL("../.next/standalone/server.js", import.meta.url);
const requiredFile = new URL("../.next/required-server-files.json", import.meta.url);

const required = JSON.parse(fs.readFileSync(requiredFile, "utf8"));
let source = fs.readFileSync(serverFile, "utf8");

const match = source.match(/^const nextConfig = (\{.*\})$/m);
if (!match) {
  console.error("[patch-server-config] could not find the nextConfig line in server.js");
  process.exit(1);
}

source = source.replace(match[1], JSON.stringify(required.config));
fs.writeFileSync(serverFile, source);

for (const envFile of [".env", ".env.local", ".env.production", ".env.production.local", ".env.development", ".env.test"]) {
  fs.rmSync(new URL(`../.next/standalone/${envFile}`, import.meta.url), { force: true });
}

if (!source.includes("instantInsights")) {
  console.error("[patch-server-config] patched config still lacks instantInsights — required-server-files.json may be stale");
  process.exit(1);
}

console.log("[patch-server-config] server.js config replaced with .next/required-server-files.json config");
