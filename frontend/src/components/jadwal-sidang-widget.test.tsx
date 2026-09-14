import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
});
