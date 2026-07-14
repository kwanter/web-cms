import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getRssFeed = vi.fn();

vi.mock("@/lib/cms-client", () => ({
  getRssFeed: (...args: unknown[]) => getRssFeed(...args),
}));

import { GET } from "./route";

beforeEach(() => {
  getRssFeed.mockReset();
  getRssFeed.mockResolvedValue({
    data: [],
    meta: { total: 0, per_page: 10, current_page: 1, last_page: 1, has_more: false },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function request(url: string) {
  return new Request(url);
}

describe("GET /api/public/rss", () => {
  it("forwards documented params to the signed server client", async () => {
    const res = await GET(
      request("http://localhost/api/public/rss?source=MA&page=2&per_page=5"),
    );
    expect(res.status).toBe(200);
    expect(getRssFeed).toHaveBeenCalledWith({
      source: "MA",
      page: 2,
      per_page: 5,
    });
  });

  it("rejects invalid page", async () => {
    const res = await GET(request("http://localhost/api/public/rss?page=0"));
    expect(res.status).toBe(400);
    expect(getRssFeed).not.toHaveBeenCalled();
  });

  it("rejects oversized per_page", async () => {
    const res = await GET(request("http://localhost/api/public/rss?per_page=999"));
    expect(res.status).toBe(400);
    expect(getRssFeed).not.toHaveBeenCalled();
  });

  it("returns 502 when the signed client throws", async () => {
    getRssFeed.mockRejectedValueOnce(new Error("upstream"));
    const res = await GET(request("http://localhost/api/public/rss"));
    expect(res.status).toBe(502);
  });
});
