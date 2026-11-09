import { beforeEach, describe, expect, it, vi } from "vitest";

const { getJadwalSidangMock, redirectMock } = vi.hoisted(() => ({
  getJadwalSidangMock: vi.fn(),
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/cms-client", () => ({
  getJadwalSidang: getJadwalSidangMock,
}));

vi.mock("@/lib/cms-mappers", () => ({
  mapScheduleScreenData: (items: unknown[], filters: unknown, pagination: unknown) => ({
    items,
    filters,
    pagination,
  }),
}));

// `redirect` throws in a real render; capture the target instead.
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    redirectMock(href);
    throw new Error(`NEXT_REDIRECT:${href}`);
  },
}));

import SchedulePage from "./page";

describe("SchedulePage page clamping", () => {
  beforeEach(() => {
    redirectMock.mockReset();
    getJadwalSidangMock.mockReset();
  });

  it("redirects past-the-end pages to the last page, keeping the filters", async () => {
    getJadwalSidangMock.mockResolvedValue({
      data: [],
      current_page: 9,
      last_page: 2,
      per_page: 10,
      total: 14,
    });

    await expect(
      SchedulePage({
        searchParams: Promise.resolve({ page: "9", date: "2026-11-10", keyword: "pidana" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/jadwal-sidang?date=2026-11-10&keyword=pidana&page=2");

    expect(redirectMock).toHaveBeenCalledWith(
      "/jadwal-sidang?date=2026-11-10&keyword=pidana&page=2",
    );
  });

  it("normalises a non-numeric page before asking the API", async () => {
    getJadwalSidangMock.mockResolvedValue({
      data: [],
      current_page: 1,
      last_page: 1,
      per_page: 10,
      total: 0,
    });

    await SchedulePage({ searchParams: Promise.resolve({ page: "abc" }) });

    expect(getJadwalSidangMock).toHaveBeenCalledWith({
      date: undefined,
      keyword: undefined,
      page: 1,
    });
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("renders an in-range page without redirecting", async () => {
    getJadwalSidangMock.mockResolvedValue({
      data: [],
      current_page: 2,
      last_page: 3,
      per_page: 10,
      total: 25,
    });

    await SchedulePage({ searchParams: Promise.resolve({ page: "2" }) });

    expect(redirectMock).not.toHaveBeenCalled();
  });
});
