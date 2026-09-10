import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchStatusState } from "@/lib/status-fetch";

const payload = {
  app: { name: "CMS", version: "1.0.0", environment: "production", maintenance: false },
  deploy: { at: null, sha: null, by: null },
  db: { status: "healthy" },
  cache: { status: "healthy" },
  queue: { connection: "database", pending: 0, failed: 0 },
  disk: { status: "healthy" },
};

describe("fetchStatusState", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns ok with parsed data on a 200 payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })),
    );

    const result = await fetchStatusState();

    expect(result).toEqual({ state: "ok", data: payload });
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
