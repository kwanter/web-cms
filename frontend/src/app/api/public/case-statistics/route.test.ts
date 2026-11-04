import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

import type { ApiCaseStatistic } from "@/lib/cms-types";

const getCaseStatistics = vi.fn();

vi.mock("@/lib/cms-client", () => ({
  getCaseStatistics: (...args: unknown[]) => getCaseStatistics(...args),
}));


beforeEach(() => {
  // Pin the Makassar clock so the six-year window is 2021..2026 in tests.
  vi.useFakeTimers({ now: new Date("2026-10-31T03:00:00Z") });
  getCaseStatistics.mockReset();
  getCaseStatistics.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function stat(overrides: Partial<ApiCaseStatistic> = {}): ApiCaseStatistic {
  return {
    id: 1,
    period: "2026-10",
    case_type: "pidana",
    classification: "Pidana Umum",
    sisa_bulan_lalu: 3,
    perkara_masuk: 10,
    putus: 8,
    minutasi: 7,
    belum_minutasi: 1,
    sisa: 5,
    ...overrides,
  };
}

function request(query?: string) {
  const url = query
    ? `http://localhost/api/public/case-statistics?${query}`
    : "http://localhost/api/public/case-statistics";
  return new Request(url);
}

describe("GET /api/public/case-statistics", () => {
  it("fetches the signed client for the requested period and unwraps {data}", async () => {
    getCaseStatistics.mockResolvedValue([stat()]);
    const res = await GET(request("period=2026-10"));

    expect(res.status).toBe(200);
    expect(getCaseStatistics).toHaveBeenCalledTimes(1);
    expect(getCaseStatistics).toHaveBeenCalledWith("2026-10");
    await expect(res.json()).resolves.toEqual({ data: [stat()] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("excludes traffic-case classifications (homepage parity)", async () => {
    getCaseStatistics.mockResolvedValue([
      stat({ id: 2, classification: "Lalu Lintas" }),
      stat({ id: 3, classification: "pelanggaran lalu lintas lainnya" }),
      stat({ id: 4, classification: "LALU & LINTAS GABUNGAN" }),
      stat({ id: 5, classification: "Laluan Lintas Kota" }),
      stat({ id: 6, classification: "Pidana Umum" }),
      stat({ id: 7, classification: "Perdata" }),
    ]);
    const res = await GET(request("period=2026-10"));
    const body = (await res.json()) as { data: ApiCaseStatistic[] };

    expect(res.status).toBe(200);
    expect(body.data.map((row) => row.id)).toEqual([6, 7]);
  });

  it("never shows rows from another period under the requested period", async () => {
    getCaseStatistics.mockResolvedValue([
      stat({ id: 1, period: "2026-10" }),
      stat({ id: 2, period: "2026-09" }),
      stat({ id: 3, period: "2026-11" }),
    ]);
    const res = await GET(request("period=2026-10"));
    const body = (await res.json()) as { data: ApiCaseStatistic[] };

    expect(body.data.map((row) => row.id)).toEqual([1]);
  });

  it("returns an explicit empty list for an upstream-empty period", async () => {
    getCaseStatistics.mockResolvedValue([]);
    const res = await GET(request("period=2021-01"));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ data: [] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects a missing period without calling upstream", async () => {
    for (const url of [undefined, "period="]) {
      getCaseStatistics.mockClear();
      const res = await GET(request(url));

      expect(res.status).toBe(400);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(getCaseStatistics).not.toHaveBeenCalled();
    }
  });

  it("rejects invalid month and year strings", async () => {
    for (const period of ["2026-13", "2026-00", "2026-1", "10-2026", "2026/10", "abc"]) {
      getCaseStatistics.mockClear();
      const res = await GET(request(`period=${encodeURIComponent(period)}`));

      expect(res.status, period).toBe(400);
      expect(getCaseStatistics, period).not.toHaveBeenCalled();
    }
  });

  it("rejects years outside the six-year window (2021..2026)", async () => {
    for (const period of ["2020-12", "2027-01", "2019-06"]) {
      getCaseStatistics.mockClear();
      const res = await GET(request(`period=${period}`));

      expect(res.status, period).toBe(400);
      expect(getCaseStatistics, period).not.toHaveBeenCalled();
    }

    for (const period of ["2021-01", "2026-12"]) {
      getCaseStatistics.mockClear();
      const res = await GET(request(`period=${period}`));

      expect(res.status, period).toBe(200);
      expect(getCaseStatistics, period).toHaveBeenCalledWith(period);
    }
  });

  it("rejects a duplicated period parameter", async () => {
    const res = await GET(request("period=2026-10&period=2026-11"));

    expect(res.status).toBe(400);
    expect(getCaseStatistics).not.toHaveBeenCalled();
  });

  it("rejects unsupported query keys, including case_type and array-like period", async () => {
    for (const query of [
      "period=2026-10&case_type=pidana",
      "period[]=2026-10",
      "period=2026-10&foo=1",
      "case_type=pidana",
    ]) {
      getCaseStatistics.mockClear();
      const res = await GET(request(query));

      expect(res.status, query).toBe(400);
      expect(getCaseStatistics, query).not.toHaveBeenCalled();
    }
  });

  it("maps upstream failure to a safe Indonesian 502 without leaking details", async () => {
    getCaseStatistics.mockRejectedValueOnce(new Error("upstream ECONNREFUSED secret-token"));
    const res = await GET(request("period=2026-10"));
    const body = (await res.json()) as { error: string };

    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(body.error).toBe("Gagal memuat statistik perkara. Coba beberapa saat lagi.");
    expect(body.error).not.toContain("upstream");
    expect(body.error).not.toContain("secret-token");
  });
});
