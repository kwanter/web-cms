import { afterEach, describe, expect, it, vi } from "vitest";

import { getJadwalSidang, getRssFeed } from "@/lib/cms-browser-client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cms-browser-client", () => {
  it("calls the allowlisted RSS route with only documented query keys", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [],
          meta: { total: 0, per_page: 10, current_page: 1, last_page: 1, has_more: false },
        }),
        // capture for assertion
        url,
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    await getRssFeed({ source: "Badilum", page: 2, per_page: 10 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const called = String(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(called).toContain("/api/public/rss");
    expect(called).toContain("source=Badilum");
    expect(called).toContain("page=2");
    expect(called).toContain("per_page=10");
    // Never hits Laravel public paths directly from the browser client.
    expect(called).not.toContain("/api/v1/public");
  });

  it("calls the allowlisted jadwal-sidang route", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      status: 200,
      json: async () => ({
        data: [],
        current_page: 1,
        last_page: 1,
        per_page: 20,
        total: 0,
      }),
      url: String(input),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await getJadwalSidang({ date: "2026-07-11", page: 1 });

    expect(fetchMock).toHaveBeenCalled();
    const called = String(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(called).toContain("/api/public/jadwal-sidang");
    expect(called).toContain("date=2026-07-11");
    expect(called).not.toContain("/api/v1/public");
  });

  it("throws on non-OK responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => ({ error: "fail" }),
      })),
    );
    await expect(getRssFeed()).rejects.toThrow(/502/);
  });
});
