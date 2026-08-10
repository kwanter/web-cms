import { NextResponse } from "next/server";

import { trackVisitor } from "@/lib/cms-client";

// AUD-44: coarse in-memory per-IP rate limit (60/min) so the unauthenticated
// beacon cannot be spammed into the backend visitors table. Module-scoped map;
// reset on process restart — adequate for an abuse throttle.
const RATE_LIMIT_PER_MINUTE = 60;
const hitsByIp = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const hits = (hitsByIp.get(ip) ?? []).filter((t) => t > windowStart);

  if (hits.length >= RATE_LIMIT_PER_MINUTE) {
    hitsByIp.set(ip, hits);
    return true;
  }

  hits.push(now);
  hitsByIp.set(ip, hits);
  return false;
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
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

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
    await trackVisitor(path, referer ?? undefined);

    return NextResponse.json({ status: "recorded" }, { status: 202 });
  } catch (error) {
    console.error("Visitor proxy failed", error);

    return NextResponse.json({ error: "Unable to track visitor" }, { status: 502 });
  }
}
