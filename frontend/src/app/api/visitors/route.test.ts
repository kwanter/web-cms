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
    expect(trackVisitor).toHaveBeenCalledWith("/berita/1", "https://example.com/x");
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
    expect(trackVisitor).toHaveBeenCalledWith("/berita/1", "https://www.google.com/search");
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
});
