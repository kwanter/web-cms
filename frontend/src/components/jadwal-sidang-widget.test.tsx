import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { getJadwalSidang } from "@/lib/cms-browser-client";

vi.mock("@/lib/cms-browser-client", () => ({
  getJadwalSidang: vi.fn(),
}));

const emptyPage = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 10,
  total: 0,
};

function dateInput(): HTMLInputElement {
  return screen.getByLabelText("Tanggal Sidang") as HTMLInputElement;
}

describe("JadwalSidangWidget", () => {
  beforeEach(() => {
    vi.mocked(getJadwalSidang).mockResolvedValue(emptyPage);
  });

  afterEach(cleanup);

  it("defaults to the server-provided court-local date", async () => {
    render(<JadwalSidangWidget defaultDate="2026-09-14" />);

    await waitFor(() => {
      expect(getJadwalSidang).toHaveBeenCalledWith({ date: "2026-09-14", page: 1 });
    });
    expect(dateInput().value).toBe("2026-09-14");
  });

  it("shows the today empty-state copy when the default date has no hearings", async () => {
    render(<JadwalSidangWidget defaultDate="2026-09-14" />);

    expect(
      await screen.findByText(/Tidak ada jadwal sidang hari ini/),
    ).toBeInTheDocument();
  });

  it("falls back to the upcoming window when the date is cleared", async () => {
    render(<JadwalSidangWidget defaultDate="2026-09-14" />);

    fireEvent.change(dateInput(), { target: { value: "" } });

    await waitFor(() => {
      expect(getJadwalSidang).toHaveBeenLastCalledWith({ date: undefined, page: 1 });
    });
    expect(await screen.findByText(/14 hari ke depan/)).toBeInTheDocument();
  });

  it("clears an error while retrying the selected date", async () => {
    let finishRetry!: (value: typeof emptyPage) => void;
    vi.mocked(getJadwalSidang).mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
    render(<JadwalSidangWidget defaultDate="2026-09-14" />);
    fireEvent.click(await screen.findByRole("button", { name: "Coba Lagi" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(getJadwalSidang).toHaveBeenLastCalledWith({ date: "2026-09-14", page: 1 });
    await act(async () => finishRetry(emptyPage));
    expect(await screen.findByText(/Tidak ada jadwal sidang hari ini/)).toBeInTheDocument();
  });

  it("ignores an old date response after the date changes", async () => {
    let failOld!: (reason: Error) => void;
    vi.mocked(getJadwalSidang).mockImplementationOnce(() => new Promise((_resolve, reject) => { failOld = reject; }))
      .mockResolvedValueOnce(emptyPage);
    render(<JadwalSidangWidget defaultDate="2026-09-14" />);
    fireEvent.change(dateInput(), { target: { value: "2026-09-15" } });
    await screen.findByText(/Tidak ada jadwal sidang pada tanggal ini/);
    await act(async () => failOld(new Error("stale failure")));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(dateInput().value).toBe("2026-09-15");
  });
});
