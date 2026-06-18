import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiAuthError, getPost, getPosts } from "@/lib/cms-client";

// Regression coverage for cms-client silent error swallowing.
// Background: bare `catch { return empty }` collapsed every backend
// failure (401, 500, network) into an empty payload. Fix re-throws
// ApiAuthError and hard server errors so error.tsx / maintenance
// redirect can react. See laravel-review-anti-slop-bugs.md pattern #3.

const ORIGINAL_SECRET = process.env.BACKEND_API_SHARED_SECRET;
const ORIGINAL_BASE_URL = process.env.BACKEND_API_BASE_URL;

function mockFetch(status: number, body: unknown = {}) {
  const response: Partial<Response> = {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
  vi.stubGlobal("fetch", vi.fn(async () => response as Response));
}

beforeEach(() => {
  process.env.BACKEND_API_SHARED_SECRET = "test-secret";
  process.env.BACKEND_API_BASE_URL = "http://test.local/api/v1/public";
});

afterEach(() => {
  process.env.BACKEND_API_SHARED_SECRET = ORIGINAL_SECRET;
  process.env.BACKEND_API_BASE_URL = ORIGINAL_BASE_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cms-client error propagation", () => {
  it("rethrows ApiAuthError on 401 instead of returning empty", async () => {
    mockFetch(401, { message: "unauthorized" });

    await expect(getPosts()).rejects.toBeInstanceOf(ApiAuthError);
  });

  it("returns null on genuine 404 with allow404", async () => {
    mockFetch(404, { message: "not found" });

    await expect(getPost("missing-slug")).resolves.toBeNull();
  });

  it("rethrows on 5xx instead of silently returning empty", async () => {
    mockFetch(500, { message: "internal error" });

    await expect(getPosts()).rejects.toThrow(/CMS request failed/);
  });

  it("degrades to empty payload during static production build (NEXT_PHASE)", async () => {
    // No live backend is reachable during `next build` prerender. The
    // client must return an empty payload there so SSG completes, while
    // keeping fail-closed behavior at request time (covered above).
    process.env.NEXT_PHASE = "phase-production-build";
    try {
      const result = await getPosts();
      // Paginated fetchers return an object with an empty data array.
      expect(result.data).toEqual([]);
    } finally {
      delete process.env.NEXT_PHASE;
    }
  });
});
