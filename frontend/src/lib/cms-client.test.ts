import { createHmac } from "node:crypto";
import http from "node:http";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The public readers are wrapped in Next's data cache. This suite drives the
// real transport against a loopback stub, so the cache is a pass-through here;
// cms-cache.test.ts owns the caching behaviour.
vi.mock("next/cache", () => ({
  unstable_cache: (load: unknown) => load,
}));

import {
  getApplications,
  getCaseStatistics,
  getGallery,
  getHomepage,
  getNavigation,
  getPost,
  getPosts,
} from "@/lib/cms-client";
import { ApiAuthError, hashBody } from "@/lib/cms-transport";

const SECRET = "test-secret";

interface StubResponse {
  status: number;
  headers?: Record<string, string>;
  body?: string;
}

interface Stub {
  port: number;
  close: () => Promise<void>;
}

const stubs: Stub[] = [];

function startStub(handler: (url: string, headers: http.IncomingHttpHeaders) => StubResponse): Promise<Stub> {
  const server = http.createServer((req, res) => {
    const r = handler(req.url ?? "", req.headers);
    try {
      res.writeHead(r.status, {
        "content-type": "application/json",
        ...(r.headers ?? {}),
      });
      res.end(r.body ?? "");
    } catch {
      // ignore
    }
  });
  return new Promise<Stub>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      const stub: Stub = {
        port,
        close: () => new Promise<void>((r) => server.close(() => r())),
      };
      stubs.push(stub);
      resolve(stub);
    });
  });
}

/** Reserve then release a port so connection attempts refuse deterministically. */
async function closedPort(): Promise<number> {
  const stub = await startStub(() => ({ status: 200, body: "{}" }));
  const port = stub.port;
  await stub.close();
  stubs.pop();
  return port;
}

const ENV_KEYS = [
  "BACKEND_API_BASE_URL",
  "BACKEND_API_SHARED_SECRET",
  "BACKEND_API_KEY_ID",
  "BACKEND_API_BUILD_SHARED_SECRET",
  "NEXT_PHASE",
  "CI",
  "CI_ALLOW_EMPTY_CMS_PRERENDER",
] as const;

const ORIGINAL: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) ORIGINAL[k] = process.env[k];
  for (const k of ENV_KEYS) delete process.env[k];
  process.env.BACKEND_API_SHARED_SECRET = SECRET;
});

afterEach(async () => {
  for (const k of ENV_KEYS) {
    if (ORIGINAL[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL[k];
  }
  while (stubs.length) {
    const s = stubs.pop()!;
    await s.close();
  }
});

function pointAt(stub: Stub) {
  process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${stub.port}/api/v1/public`;
}

function setGate(on: boolean) {
  if (on) {
    process.env.NEXT_PHASE = "phase-production-build";
    process.env.CI = "true";
    process.env.CI_ALLOW_EMPTY_CMS_PRERENDER = "1";
  }
}

describe("validation-CI fixture gate", () => {
  it("returns inert payloads (no backend) when all three conditions hold", async () => {
    setGate(true);
    // No backend configured at all — fixture mode must NOT attempt a request.
    expect(await getHomepage()).toBeNull();
    expect(await getNavigation()).toEqual({ header: [], footer: [] });
    expect(await getPosts()).toEqual({
      data: [],
      current_page: 1,
      last_page: 1,
      total: 0,
      detailFreshUntil: 0,
    });
    expect(await getPost("anything")).toBeNull();
  });

  it("fails closed (performs a real read) when only NEXT_PHASE + CI are set", async () => {
    process.env.NEXT_PHASE = "phase-production-build";
    process.env.CI = "true";
    const port = await closedPort();
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${port}/api/v1/public`;
    // No fixture flag → real request attempted → connection refused.
    await expect(getPosts()).rejects.toThrow();
  });

  it("fails closed when CI flag is set but NEXT_PHASE is not build phase", async () => {
    process.env.CI = "true";
    process.env.CI_ALLOW_EMPTY_CMS_PRERENDER = "1";
    const port = await closedPort();
    process.env.BACKEND_API_BASE_URL = `http://127.0.0.1:${port}/api/v1/public`;
    await expect(getPosts()).rejects.toThrow();
  });
});

describe("required-resource error propagation", () => {
  it("getHomepage throws on a required-endpoint 404 (no allow404 fallback)", async () => {
    const stub = await startStub(() => ({ status: 404, body: "{}" }));
    pointAt(stub);
    await expect(getHomepage()).rejects.toThrow(/Required CMS endpoint.*404/);
  });

  it("getNavigation propagates 5xx instead of returning empty menus", async () => {
    const stub = await startStub(() => ({ status: 500, body: "{}" }));
    pointAt(stub);
    await expect(getNavigation()).rejects.toThrow(/500/);
  });

  it("getNavigation propagates 401 as ApiAuthError", async () => {
    const stub = await startStub(() => ({ status: 401, body: "{}" }));
    pointAt(stub);
    await expect(getNavigation()).rejects.toBeInstanceOf(ApiAuthError);
  });

  it("getPost returns null on a user-resource 404 (notFound-compatible)", async () => {
    const stub = await startStub(() => ({ status: 404, body: "{}" }));
    pointAt(stub);
    await expect(getPost("missing-slug")).resolves.toBeNull();
  });

  it("getPost propagates 5xx", async () => {
    const stub = await startStub(() => ({ status: 502, body: "{}" }));
    pointAt(stub);
    await expect(getPost("any")).rejects.toThrow(/502/);
  });

  it("getPosts returns parsed data on a 200 with a populated payload", async () => {
    const stub = await startStub(() => ({
      status: 200,
      body: JSON.stringify({
        data: [{ id: 1 }],
        current_page: 1,
        last_page: 1,
        total: 1,
      }),
    }));
    pointAt(stub);
    const posts = await getPosts();
    expect(posts.data).toHaveLength(1);
  });

  it("getPosts renders an intentional empty state on 200 with empty data", async () => {
    const stub = await startStub(() => ({
      status: 200,
      body: JSON.stringify({
        data: [],
        current_page: 1,
        last_page: 1,
        total: 0,
      }),
    }));
    pointAt(stub);
    const posts = await getPosts();
    expect(posts.data).toEqual([]);
    expect(posts.total).toBe(0);
  });
});

describe("post listing freshness for detail recovery", () => {
  it.each([
    ["MISS", undefined, 30],
    ["EXPIRED", undefined, 30],
    ["HIT", "290", 10],
    ["HIT", "300", 0],
    ["HIT", undefined, 0],
    ["HIT", "invalid", 0],
    ["STALE", "2", 0],
    ["UPDATING", "2", 0],
  ] as const)("bounds recovery for %s with age %s", async (status, age, seconds) => {
    const stub = await startStub(() => ({
      status: 200,
      headers: { "cf-cache-status": status, ...(age ? { age } : {}) },
      body: JSON.stringify({ data: [{ id: 977 }] }),
    }));
    pointAt(stub);

    const started = Date.now();
    const listing = await getPosts("artikel");
    expect(listing.data).toEqual([{ id: 977 }]);
    if (seconds === 0) {
      expect(listing.detailFreshUntil).toBe(0);
    } else {
      expect(listing.detailFreshUntil).toBeGreaterThanOrEqual(started + seconds * 1000);
      expect(listing.detailFreshUntil).toBeLessThanOrEqual(Date.now() + seconds * 1000);
    }
  });
});

describe("gallery queries", () => {
  it("signs canonical first-page tabs and preserves deeper pages", async () => {
    const urls: string[] = [];
    const stub = await startStub((url, headers) => {
      urls.push(url);
      const [path, query] = url.split("?");
      const canonical = [headers["x-api-timestamp"], "GET", path, query, hashBody("")].join(".");
      const expected = createHmac("sha256", SECRET).update(canonical).digest("hex");
      if (headers["x-api-signature"] !== expected) return { status: 401, body: "{}" };
      return { status: 200, body: JSON.stringify({ data: [], total: 0 }) };
    });
    pointAt(stub);

    await getGallery();
    await getGallery(1, "all");
    await getGallery(1, "photo");
    await getGallery(2, "video");
    expect(urls).toEqual([
      "/api/v1/public/gallery?page=1",
      "/api/v1/public/gallery?page=1",
      "/api/v1/public/gallery?page=1&type=photo",
      "/api/v1/public/gallery?page=2&type=video",
    ]);
  });
});

describe("shared-cache versioned fetchers", () => {
  it("getApplications sends v=2 (cache-key version) and unwraps the envelope", async () => {
    let seenUrl = "";
    const stub = await startStub((url) => {
      seenUrl = url;
      return {
        status: 200,
        body: JSON.stringify({ data: [{ id: 1, name: "Aplikasi Contoh" }] }),
      };
    });
    pointAt(stub);

    const applications = await getApplications("homepage");

    // `v` versions the shared-cache key past the bare-array wire shape; the
    // edge caches these reads publicly for 300 seconds, so dropping it would let a
    // pre-deploy array response reach the envelope unwrap.
    expect(seenUrl).toContain("location=homepage");
    expect(seenUrl).toContain("v=2");
    expect(applications).toEqual([{ id: 1, name: "Aplikasi Contoh" }]);
  });

  it("getCaseStatistics sends v=2 (cache-key version) and unwraps the envelope", async () => {
    let seenUrl = "";
    const stub = await startStub((url) => {
      seenUrl = url;
      return {
        status: 200,
        body: JSON.stringify({ data: [{ id: 1, period: "2026-03" }] }),
      };
    });
    pointAt(stub);

    const statistics = await getCaseStatistics("2026-03", "pidana");

    expect(seenUrl).toContain("period=2026-03");
    expect(seenUrl).toContain("case_type=pidana");
    expect(seenUrl).toContain("v=2");
    expect(statistics).toEqual([{ id: 1, period: "2026-03" }]);
  });

  it("getApplications surfaces a stale bare-array shape instead of an empty list", async () => {
    const stub = await startStub(() => ({
      status: 200,
      body: JSON.stringify([{ id: 1, name: "Aplikasi Lama" }]),
    }));
    pointAt(stub);

    // A pre-v cache entry (bare array) has no `.data`; falling back to []
    // would silently render "no applications" and hide the wire drift.
    await expect(getApplications()).resolves.toBeUndefined();
  });
});
