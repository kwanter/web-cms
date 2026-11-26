import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchStatusState } from "@/lib/status-fetch";

const payload = {
  app: { name: "CMS", version: "1.0.0", environment: "production", maintenance: false },
  deploy: { at: "2026-11-26T00:00:00Z", sha: "deadbeef123", by: "ops" },
  db: { status: "healthy", driver: "mysql", error: "secret" },
  cache: { status: "healthy", driver: "redis", error: "secret" },
  queue: { connection: "database", pending: 0, failed: 0 },
  disk: { status: "healthy", path: "/var/www/secret", free_gb: 10, total_gb: 50 },
};

describe("fetchStatusState", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("projects only coarse public status fields and strips sensitive diagnostics on 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })),
    );

    const result = await fetchStatusState();

    expect(result).toEqual({
      state: "ok",
      data: {
        app: { name: "CMS", version: "1.0.0", maintenance: false },
        deploy: { at: "2026-11-26T00:00:00Z" },
        db: { status: "healthy" },
        cache: { status: "healthy" },
        queue: { status: "healthy" },
        disk: { status: "healthy" },
      },
    });
  });

  it("classifies non-OK responses as an HTTP error with the status code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })),
    );

    const result = await fetchStatusState();

    expect(result).toEqual({ state: "error", status: 503 });
  });

  it("classifies network failure as unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const result = await fetchStatusState();

    expect(result).toEqual({ state: "unreachable" });
  });

  it("classifies a malformed 200 payload as an error, not unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError("Unexpected token");
        },
      })),
    );

    const result = await fetchStatusState();

    expect(result).toEqual({ state: "error", status: 200 });
  });
});
