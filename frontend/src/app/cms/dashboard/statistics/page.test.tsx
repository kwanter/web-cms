import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/statistics",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminList: vi.fn(),
    adminDelete: vi.fn(),
  };
});

import { adminDelete, adminList } from "@/lib/cms-admin-client";

import StatisticsPage from "./page";

import type { AdminCaseStatistic } from "@/lib/cms-admin-types";

const statistic: AdminCaseStatistic = {
  id: 21,
  period: "2026-08",
  case_type: "Perdata",
  classification: "Gugatan",
  sisa_bulan_lalu: 3,
  perkara_masuk: 10,
  putus: 8,
  minutasi: 7,
  belum_minutasi: 1,
  sisa: 5,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminCaseStatistic[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 15, total: data.length },
});

describe("StatisticsPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
  });
  afterEach(cleanup);

  it("loads statistics from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([statistic]));

    render(<StatisticsPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/case-statistics",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect((await screen.findAllByText(statistic.case_type)).length).toBeGreaterThan(0);
  });

  it("deletes a statistic through the right endpoint", async () => {
    // First fetch shows the row; the post-delete refetch returns empty so the
    // test proves the shared delete action actually refreshes the list.
    vi.mocked(adminList)
      .mockResolvedValueOnce(paginated([statistic]))
      .mockResolvedValueOnce(paginated([]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<StatisticsPage />);

    const cell = await screen.findByText(statistic.case_type);
    const row = cell.closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/case-statistics", statistic.id),
    );
    await waitFor(() =>
      expect(screen.queryByText(statistic.case_type)).not.toBeInTheDocument(),
    );
  });
});
