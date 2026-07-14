import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getJadwalSidang = vi.fn();

vi.mock("@/lib/cms-client", () => ({
  getJadwalSidang: (...args: unknown[]) => getJadwalSidang(...args),
}));

import { GET } from "./route";

beforeEach(() => {
  getJadwalSidang.mockReset();
  getJadwalSidang.mockResolvedValue({
    data: [],
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function request(url: string) {
  return new Request(url);
}

describe("GET /api/public/jadwal-sidang", () => {
  it("forwards documented params to the signed server client", async () => {
    const res = await GET(
      request("http://localhost/api/public/jadwal-sidang?date=2026-07-11&page=1"),
    );
    expect(res.status).toBe(200);
    expect(getJadwalSidang).toHaveBeenCalledWith({
      date: "2026-07-11",
      keyword: undefined,
      page: 1,
      per_page: undefined,
    });
  });

  it("rejects malformed date", async () => {
    const res = await GET(
      request("http://localhost/api/public/jadwal-sidang?date=11-07-2026"),
    );
    expect(res.status).toBe(400);
    expect(getJadwalSidang).not.toHaveBeenCalled();
  });

  it("rejects invalid page", async () => {
    const res = await GET(
      request("http://localhost/api/public/jadwal-sidang?page=-1"),
    );
    expect(res.status).toBe(400);
  });

  it("rejects fractional page", async () => {
    const res = await GET(
      request("http://localhost/api/public/jadwal-sidang?page=1.5"),
    );
    expect(res.status).toBe(400);
    expect(getJadwalSidang).not.toHaveBeenCalled();
  });

  it("rejects fractional per_page", async () => {
    const res = await GET(
      request("http://localhost/api/public/jadwal-sidang?per_page=2.5"),
    );
    expect(res.status).toBe(400);
    expect(getJadwalSidang).not.toHaveBeenCalled();
  });

  it("rejects keyword longer than 200 chars", async () => {
    const long = "a".repeat(201);
    const res = await GET(
      request(`http://localhost/api/public/jadwal-sidang?keyword=${long}`),
    );
    expect(res.status).toBe(400);
    expect(getJadwalSidang).not.toHaveBeenCalled();
  });

  it("returns 502 when the signed client throws", async () => {
    getJadwalSidang.mockRejectedValueOnce(new Error("upstream"));
    const res = await GET(request("http://localhost/api/public/jadwal-sidang"));
    expect(res.status).toBe(502);
  });
});
