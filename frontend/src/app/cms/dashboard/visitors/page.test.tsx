import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import VisitorAnalyticsPage from "./page";

const api = vi.hoisted(() => ({
  getVisitorOverview: vi.fn(),
  getVisitorBreakdown: vi.fn(),
  getVisitorRange: vi.fn(),
}));
vi.mock("@/lib/cms-admin-client", () => api);

beforeEach(() => {
  vi.resetAllMocks();
  api.getVisitorOverview.mockResolvedValue({ today: 5, week: 32, month: 90, year: 540, total: 1234 });
  api.getVisitorBreakdown.mockResolvedValue({ data: [] });
});
afterEach(cleanup);

it("switches from daily counts to monthly labels without sending a stale month", async () => {
  api.getVisitorBreakdown
    .mockResolvedValueOnce({ data: [{ label: "2026-02-11", value: 20 }] })
    .mockResolvedValueOnce({ data: [{ label: "02", value: 51 }] });
  render(<VisitorAnalyticsPage />);

  expect(await screen.findByText("2026-02-11")).toBeVisible();
  expect(screen.getByText("1.234")).toBeVisible();
  const [group, year, month] = screen.getAllByRole<HTMLSelectElement>("combobox");
  expect(api.getVisitorBreakdown).toHaveBeenCalledWith("daily", Number(year.value), Number(month.value));
  fireEvent.change(group, { target: { value: "monthly" } });

  expect(await screen.findByText("Februari")).toBeVisible();
  expect(screen.queryByText("2026-02-11")).toBeNull();
  expect(month).not.toBeInTheDocument();
  expect(api.getVisitorBreakdown).toHaveBeenLastCalledWith("monthly", Number(year.value), undefined);
});

it("keeps the selected range after a failed query and shows both totals on retry", async () => {
  api.getVisitorRange.mockRejectedValueOnce(new Error("Permintaan gagal"))
    .mockResolvedValueOnce({ unique_visitors: 67, total_visits: 12345 });
  const { container } = render(<VisitorAnalyticsPage />);
  expect(await screen.findByText("Tidak ada data untuk periode ini.")).toBeVisible();
  const [from, to] = container.querySelectorAll("input[type=date]");
  fireEvent.change(from, { target: { value: "2026-03-01" } });
  fireEvent.change(to, { target: { value: "2026-03-07" } });
  const submit = screen.getByRole("button", { name: "Cari" });
  fireEvent.click(submit);
  expect(await screen.findByText("Permintaan gagal")).toBeVisible();
  fireEvent.click(submit);
  expect(await screen.findByText("12.345")).toBeVisible();
  expect(screen.getByText("67")).toBeVisible();
  expect(screen.queryByText("Permintaan gagal")).toBeNull();
  expect(api.getVisitorRange).toHaveBeenLastCalledWith("2026-03-01", "2026-03-07");
});
