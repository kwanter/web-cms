import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminCreate: vi.fn(),
    adminShow: vi.fn(),
    adminUpdate: vi.fn(),
  };
});

import { adminCreate, adminShow, adminUpdate } from "@/lib/cms-admin-client";

import StatisticEditor from "./statistic-editor";

import type { AdminCaseStatistic } from "@/lib/cms-admin-types";

const statistic: AdminCaseStatistic = {
  id: 21,
  period: "2026-04",
  case_type: "perdata",
  classification: "Gugatan",
  sisa_bulan_lalu: 10,
  perkara_masuk: 20,
  putus: 15,
  minutasi: 12,
  belum_minutasi: 3,
  sisa: 15,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("StatisticEditor", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
  });
  afterEach(cleanup);

  it("edit mode: loads the statistic and renders loaded values in their inputs", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: statistic });

    render(<StatisticEditor statisticId={statistic.id} />);

    await waitFor(() =>
      expect(adminShow).toHaveBeenCalledWith("admin/case-statistics", statistic.id),
    );
    expect(await screen.findByLabelText("Periode")).toHaveValue("2026-04");
    expect(screen.getByLabelText("Tipe Perkara")).toHaveValue("perdata");
  });

  it("edit mode: submitting an unchanged form updates the record and redirects", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: statistic });
    vi.mocked(adminUpdate).mockResolvedValue({ data: statistic });

    const user = userEvent.setup();
    render(<StatisticEditor statisticId={statistic.id} />);

    await screen.findByLabelText("Periode");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdate).toHaveBeenCalledWith(
        "admin/case-statistics",
        statistic.id,
        expect.objectContaining({
          period: "2026-04",
          case_type: "perdata",
          classification: "Gugatan",
          sisa_bulan_lalu: 10,
          perkara_masuk: 20,
          putus: 15,
          minutasi: 12,
          belum_minutasi: 3,
          sisa: 15,
        }),
      ),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/statistics");
  });

  it("create mode: submitting creates the record and redirects", async () => {
    vi.mocked(adminCreate).mockResolvedValue({ data: statistic });

    const user = userEvent.setup();
    render(<StatisticEditor />);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminCreate).toHaveBeenCalledWith(
        "admin/case-statistics",
        expect.objectContaining({ period: "", sisa_bulan_lalu: 0 }),
      ),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/statistics");
  });
});
