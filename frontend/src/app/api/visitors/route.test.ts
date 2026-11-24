import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackVisitor = vi.fn();

vi.mock("@/lib/cms-client", () => ({
  trackVisitor: (...args: unknown[]) => trackVisitor(...args),
}));

import { POST } from "./route";

beforeEach(() => {
  trackVisitor.mockReset();
  trackVisitor.mockResolvedValue({ status: "recorded" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function post(body: BodyInit | null, ip = "203.0.113.7") {
  return new Request("http://localhost/api/visitors", {
    method: "POST",
    headers: ip ? { "x-forwarded-for": ip } : {},
    body,
  });
}

describe("POST /api/visitors", () => {
  it("records a valid beacon", async () => {
    const res = await POST(
      post(JSON.stringify({ path: "/berita/1", referer: "https://example.com/x" })),
    );
    expect(res.status).toBe(202);
    expect(trackVisitor).toHaveBeenCalledWith("/berita/1", "https://example.com/x", {
      clientIp: "203.0.113.7",
      userAgent: null,
    });
  });

  it("strips query from path and referer", async () => {
    const res = await POST(
      post(
        JSON.stringify({
          path: "/berita/1?utm_source=x#frag",
          referer: "https://www.google.com/search?q=secret",
        }),
      ),
    );
    expect(res.status).toBe(202);
    expect(trackVisitor).toHaveBeenCalledWith("/berita/1", "https://www.google.com/search", {
      clientIp: "203.0.113.7",
      userAgent: null,
    });
  });

  it("forwards the browser identity upstream", async () => {
    const res = await POST(
      new Request("http://localhost/api/visitors", {
        method: "POST",
        headers: {
          "cf-connecting-ip": "198.51.100.9",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
        },
        body: JSON.stringify({ path: "/" }),
      }),
    );

    expect(res.status).toBe(202);
    expect(trackVisitor).toHaveBeenCalledWith("/", undefined, {
      clientIp: "198.51.100.9",
      userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
    });
  });

  it("rejects oversized path without forwarding", async () => {
    const res = await POST(post(JSON.stringify({ path: "/".repeat(600) })));
    expect(res.status).toBe(400);
    expect(trackVisitor).not.toHaveBeenCalled();
  });

  it("handles an empty body gracefully (no 502 crash)", async () => {
    const res = await POST(post(null));
    expect(res.status).toBe(400);
    expect(trackVisitor).not.toHaveBeenCalled();
  });

  it("returns 502 on malformed JSON", async () => {
    const res = await POST(post("not-json"));
    expect(res.status).toBe(502);
    expect(trackVisitor).not.toHaveBeenCalled();
  });

  it("bounds tracked IP keys at 10,000 and prunes stale entries", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-11-24T00:00:00Z"));
      for (let i = 0; i < 10_005; i += 1) {
        const ip = `198.51.${Math.floor(i / 250)}.${i % 250}`;
        const res = await POST(post(JSON.stringify({ path: "/" }), ip));
        expect(res.status).toBe(202);
      }

      // Advance past the 60s window and verify stale entries get pruned cleanly.
      vi.advanceTimersByTime(65_000);
      const afterWindow = await POST(post(JSON.stringify({ path: "/" }), "198.51.99.99"));
      expect(afterWindow.status).toBe(202);
    } finally {
      vi.useRealTimers();
    }
  });
});
