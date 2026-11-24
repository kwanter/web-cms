import { NextResponse } from "next/server";

import { trackVisitor } from "@/lib/cms-client";

// AUD-44: coarse in-memory per-IP rate limit (60/min) so the unauthenticated
// beacon cannot be spammed into the backend visitors table. Module-scoped map;
// reset on process restart — adequate for an abuse throttle.
const RATE_LIMIT_PER_MINUTE = 60;
const MAX_TRACKED_IPS = 10_000;
const PRUNE_INTERVAL_MS = 10_000;
const hitsByIp = new Map<string, number[]>();
let lastPruneAt = 0;

function pruneStaleIps(windowStart: number): void {
  for (const [key, timestamps] of hitsByIp) {
    const active = timestamps.filter((t) => t > windowStart);
    if (active.length === 0) {
      hitsByIp.delete(key);
    } else if (active.length !== timestamps.length) {
      hitsByIp.set(key, active);
    }
  }
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;

  if (!hitsByIp.has(ip) && hitsByIp.size >= MAX_TRACKED_IPS) {
    if (now - lastPruneAt >= PRUNE_INTERVAL_MS) {
      pruneStaleIps(windowStart);
      lastPruneAt = now;
    }
    while (hitsByIp.size >= MAX_TRACKED_IPS) {
      const oldestKey = hitsByIp.keys().next().value;
      if (oldestKey === undefined) break;
      hitsByIp.delete(oldestKey);
    }
  }

  const hits = (hitsByIp.get(ip) ?? []).filter((t) => t > windowStart);

  if (hits.length >= RATE_LIMIT_PER_MINUTE) {
    // Delete-before-set promotes active entries to LRU tail.
    hitsByIp.delete(ip);
    hitsByIp.set(ip, hits);
    return true;
  }

  hits.push(now);
  hitsByIp.delete(ip);
  hitsByIp.set(ip, hits);
  return false;
}

// Visitor identity is a counting key, never an authorization input. Cloudflare
// overwrites CF-Connecting-IP, so it is preferred; X-Forwarded-For/x-real-ip are
// the fallbacks when the origin is hit directly (dev, LAN).
function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;

  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Only plain IPv4/IPv6 shapes reach the backend header; anything else is dropped. */
function safeClientIp(value: string): string | null {
  return /^[0-9a-fA-F.:]{2,45}$/.test(value) ? value : null;
}

/** Backend header values must be printable ASCII; the backend re-derives a coarse family. */
function safeUserAgent(value: string | null): string | null {
  if (!value) return null;
  const cleaned = value.replace(/[^\x20-\x7e]/g, "").slice(0, 512).trim();
  return cleaned === "" ? null : cleaned;
}

function safePath(value: unknown): string | null {
  if (typeof value !== "string" || value === "") return null;

  // Strip query/fragment, cap length, reject control chars.
  const path = value.split(/[?#]/, 1)[0] ?? value;
  if (path.length > 500 || /[\x00-\x1f\x7f]/.test(path)) return null;

  return path;
}

function safeReferer(value: unknown): string | null {
  if (typeof value !== "string" || value === "") return null;
  const referer = value.split("?", 1)[0] ?? value;
  return referer.length > 255 ? referer.slice(0, 255) : referer;
}

export async function POST(request: Request) {
  const ip = clientIp(request);

  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    // AUD-44: empty-body safe — the beacon used to send no body and crash the
    // handler with a SyntaxError before reaching the backend.
    const raw = await request.text();
    const payload = raw ? (JSON.parse(raw) as { path?: string; referer?: string }) : {};

    const path = safePath(payload.path);
    if (!path) {
      return NextResponse.json({ error: "Missing path" }, { status: 400 });
    }

    const referer = safeReferer(payload.referer);
    await trackVisitor(path, referer ?? undefined, {
      clientIp: safeClientIp(ip),
      userAgent: safeUserAgent(request.headers.get("user-agent")),
    });

    return NextResponse.json({ status: "recorded" }, { status: 202 });
  } catch (error) {
    console.error("Visitor proxy failed", error);

    return NextResponse.json({ error: "Unable to track visitor" }, { status: 502 });
  }
}
