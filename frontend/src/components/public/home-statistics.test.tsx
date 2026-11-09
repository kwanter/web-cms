import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomeStatistics } from "./home-statistics";

import type { ApiCaseStatistic, GroupedStats } from "@/lib/cms-types";

vi.mock("@/components/case-statistics-chart", () => ({
  CaseStatisticsChart: ({ data }: { data: Array<{ label: string; value: number }> }) => (
    <div data-testid="chart-stub" data-chart={JSON.stringify(data.map((d) => d.value))} />
  ),
}));

function stat(overrides: Partial<ApiCaseStatistic> & Pick<ApiCaseStatistic, "case_type" | "classification">): ApiCaseStatistic {
  return {
    period: "2026-10",
    sisa_bulan_lalu: 0,
    perkara_masuk: 0,
    putus: 0,
    minutasi: 0,
    belum_minutasi: 0,
    sisa: 0,
    ...overrides,
  };
}

const ssrGroups: GroupedStats = {
  keys: ["pidana", "perdata"],
  stats: {
    pidana: [
      stat({ case_type: "pidana", classification: "Perkara Pidana Biasa", sisa_bulan_lalu: 3, perkara_masuk: 12, sisa: 5 }),
    ],
    perdata: [
      stat({ case_type: "perdata", classification: "Perkara Perdata", perkara_masuk: 7, sisa: 2 }),
    ],
  },
};

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function rowsFor(period: string, caseType: string, masuk: number): ApiCaseStatistic[] {
  return [stat({ period, case_type: caseType, classification: `Klasifikasi ${caseType}`, perkara_masuk: masuk, sisa: masuk })];
}

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<unknown>>();

function renderWidget(props?: Partial<Parameters<typeof HomeStatistics>[0]>) {
  return render(
    <HomeStatistics
      groups={ssrGroups}
      currentPeriod="2026-10"
      {...props}
    />,
  );
}

function monthSelect() {
  return screen.getByRole("combobox", { name: "Bulan" });
}

function yearSelect() {
  return screen.getByRole("combobox", { name: "Tahun" });
}

function statValues(): Record<string, string> {
  const grid = document.querySelector(".stat-grid");
  if (!grid) throw new Error("stat grid is missing");
  const values: Record<string, string> = {};
  for (const card of Array.from(grid.querySelectorAll(".stat-card"))) {
    values[card.querySelector("p")?.textContent ?? ""] = card.querySelector("strong")?.textContent ?? "";
  }
  return values;
}

beforeEach(() => {
  fetchMock.mockReset();
  // Keep the browser clock aligned with the server-rendered WITA period.
  vi.setSystemTime(new Date("2026-10-31T10:00:00+08:00"));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("HomeStatistics period widget", () => {
  it("renders the SSR homepage period immediately without fetching", async () => {
    const { container } = renderWidget();

    expect(screen.getByText("Periode: Oktober 2026")).toBeInTheDocument();
    expect(statValues()).toEqual({ "Sisa Bulan Lalu": "3", Masuk: "12", "Belum Diminutasi": "0", Sisa: "5" });
    expect(screen.getByRole("tab", { name: /Pidana/ })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("chart-stub")).toHaveAttribute("data-chart", "[3,12,0,0,0,5]");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector(".stat-section__tabs")).not.toBeNull();
  });

  it("keeps the single category accessible without an orphaned tab panel", () => {
    renderWidget({
      groups: { keys: ["pidana"], stats: { pidana: ssrGroups.stats.pidana ?? [] } },
    });

    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("tabpanel")).not.toBeInTheDocument();
    expect(statValues()).toEqual({ "Sisa Bulan Lalu": "3", Masuk: "12", "Belum Diminutasi": "0", Sisa: "5" });
  });

  it("switching month hides the previous figures while loading, then shows the new period", async () => {
    const pending = Promise.withResolvers<unknown>();
    fetchMock.mockImplementationOnce(() => pending.promise);
    renderWidget();

    fireEvent.change(monthSelect(), { target: { value: "1" } });

    expect(screen.getByText("Memuat statistik perkara…")).toBeInTheDocument();
    expect(screen.getByText("Periode: Januari 2026")).toBeInTheDocument();
    expect(document.querySelector(".stat-grid")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/api/public/case-statistics?period=2026-01");

    pending.resolve(jsonResponse({ data: rowsFor("2026-01", "pidana", 4) }));
    await waitFor(() => expect(statValues()).toEqual({ Masuk: "4", "Belum Diminutasi": "0", Sisa: "4" }));
    expect(screen.getByText("Periode: Januari 2026")).toBeInTheDocument();
  });

  it("shows explicit no-data for an empty period instead of zeros", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));
    renderWidget();

    fireEvent.change(monthSelect(), { target: { value: "11" } });

    expect(await screen.findByText("Belum ada data statistik perkara untuk periode ini.")).toBeInTheDocument();
    expect(screen.getByText("Periode: November 2026")).toBeInTheDocument();
    expect(document.querySelector(".stat-grid")).toBeNull();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("offers retry after a failed load and recovers", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2026-01", "pidana", 9) }));
    renderWidget();

    fireEvent.change(monthSelect(), { target: { value: "1" } });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Gagal memuat statistik perkara.");
    fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
    expect(screen.getByText("Memuat statistik perkara…")).toBeInTheDocument();
    await waitFor(() => expect(statValues()).toEqual({ Masuk: "9", "Belum Diminutasi": "0", Sisa: "9" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toContain("period=2026-01");
  });

  it("ignores a stale response when the period changes rapidly (latest request wins)", async () => {
    const january = Promise.withResolvers<unknown>();
    const february = Promise.withResolvers<unknown>();
    fetchMock.mockImplementationOnce(() => january.promise);
    fetchMock.mockImplementationOnce(() => february.promise);
    renderWidget();

    fireEvent.change(monthSelect(), { target: { value: "1" } });
    fireEvent.change(monthSelect(), { target: { value: "2" } });

    february.resolve(jsonResponse({ data: rowsFor("2026-02", "pidana", 8) }));
    await waitFor(() => expect(statValues()).toEqual({ Masuk: "8", "Belum Diminutasi": "0", Sisa: "8" }));
    expect(screen.getByText("Periode: Februari 2026")).toBeInTheDocument();

    january.resolve(jsonResponse({ data: rowsFor("2026-01", "pidana", 99) }));
    // Let the stale response's promise chain settle fully before asserting
    // it never overwrote the newer period's figures.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByText("Periode: Februari 2026")).toBeInTheDocument();
    expect(statValues()).toEqual({ Masuk: "8", "Belum Diminutasi": "0", Sisa: "8" });
    expect(screen.queryByText("99")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps the selected category across a period change and falls back to the first category", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      data: [
        rowsFor("2026-01", "perdata", 6)[0],
        rowsFor("2026-01", "hukum", 2)[0],
      ],
    }));
    renderWidget();

    fireEvent.click(screen.getByRole("tab", { name: /Perdata/ }));
    expect(screen.getByRole("tab", { name: /Perdata/ })).toHaveAttribute("aria-selected", "true");

    fireEvent.change(monthSelect(), { target: { value: "1" } });
    await waitFor(() => expect(screen.getByRole("tab", { name: /Perdata/ })).toHaveAttribute("aria-selected", "true"));
    expect(statValues()).toEqual({ Masuk: "6", "Belum Diminutasi": "0", Sisa: "6" });

    fetchMock.mockResolvedValueOnce(jsonResponse({
      data: [...rowsFor("2026-02", "hukum", 3), ...rowsFor("2026-02", "pidana", 9)],
    }));
    fireEvent.change(monthSelect(), { target: { value: "2" } });
    await waitFor(() => expect(screen.getByRole("tab", { name: /Hukum/ })).toHaveAttribute("aria-selected", "true"));
    expect(statValues()).toEqual({ Masuk: "3", "Belum Diminutasi": "0", Sisa: "3" });
  });

  it("spans exactly six years ending at the current year, independent of the selected period", () => {
    renderWidget();

    const options = Array.from(yearSelect().querySelectorAll("option")).map((option) => option.textContent);
    expect(options).toEqual(["2026", "2025", "2024", "2023", "2022", "2021"]);

    cleanup();
    vi.setSystemTime(new Date("2027-03-15T10:00:00+08:00"));
    renderWidget({ currentPeriod: "2027-03" });
    const nextYearOptions = Array.from(yearSelect().querySelectorAll("option")).map((option) => option.textContent);
    expect(nextYearOptions).toEqual(["2027", "2026", "2025", "2024", "2023", "2022"]);
  });

  it("changing the year keeps the selected month and requests that combined period", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2025-10", "pidana", 2) }));
    renderWidget();

    fireEvent.change(yearSelect(), { target: { value: "2025" } });

    await waitFor(() => expect(statValues()).toEqual({ Masuk: "2", "Belum Diminutasi": "0", Sisa: "2" }));
    expect(screen.getByText("Periode: Oktober 2025")).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[0]).toContain("period=2025-10");
  });

  it("moves the selection and focus with arrow, Home and End keys", () => {
    renderWidget();

    const pidana = screen.getByRole("tab", { name: /Pidana/ });
    const perdata = screen.getByRole("tab", { name: /Perdata/ });

    fireEvent.keyDown(pidana, { key: "ArrowRight" });
    expect(perdata).toHaveAttribute("aria-selected", "true");
    expect(perdata).toHaveFocus();

    fireEvent.keyDown(perdata, { key: "ArrowRight" });
    expect(pidana).toHaveAttribute("aria-selected", "true");
    expect(pidana).toHaveFocus();

    fireEvent.keyDown(pidana, { key: "End" });
    expect(perdata).toHaveAttribute("aria-selected", "true");
    expect(perdata).toHaveFocus();

    fireEvent.keyDown(perdata, { key: "Home" });
    expect(pidana).toHaveAttribute("aria-selected", "true");
    expect(pidana).toHaveFocus();
  });

  it("loads the current WITA month instead of displaying the configured previous month", async () => {
    vi.setSystemTime(new Date("2026-10-31T16:05:00Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2026-11", "perdata", 2) }));
    renderWidget({ currentPeriod: "2026-11" });

    expect(monthSelect()).toHaveValue("11");
    expect(document.querySelector(".stat-grid")).toBeNull();
    await waitFor(() => expect(statValues().Masuk).toBe("2"));
    expect(screen.getByText("Periode: November 2026")).toBeInTheDocument();
  });

  it("shows no data for the current month rather than relabelling old SSR figures", async () => {
    vi.setSystemTime(new Date("2026-11-04T02:00:00Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));
    renderWidget({ currentPeriod: "2026-11" });

    expect(await screen.findByText("Belum ada data statistik perkara untuk periode ini.")).toBeInTheDocument();
    expect(monthSelect()).toHaveValue("11");
    expect(document.querySelector(".stat-grid")).toBeNull();
  });

  it("refreshes a prerendered previous month when hydrated in the same year", async () => {
    vi.setSystemTime(new Date("2026-11-04T02:00:00Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2026-11", "pidana", 4) }));
    renderWidget();

    await waitFor(() => expect(statValues().Masuk).toBe("4"));
    expect(monthSelect()).toHaveValue("11");
  });

  it("keeps the visitor's historical selection when the calendar month changes", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2026-09", "pidana", 9) }));
    renderWidget();
    fireEvent.change(monthSelect(), { target: { value: "9" } });
    await waitFor(() => expect(statValues().Masuk).toBe("9"));

    vi.setSystemTime(new Date("2026-11-01T02:00:00Z"));
    fireEvent.focus(window);

    expect(monthSelect()).toHaveValue("9");
    expect(statValues().Masuk).toBe("9");
  });

  it("advances an untouched widget on focus after the WITA month rolls over", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2026-11", "pidana", 6) }));
    renderWidget();
    expect(statValues().Masuk).toBe("12");

    vi.setSystemTime(new Date("2026-10-31T16:01:00Z"));
    fireEvent.focus(window);

    await waitFor(() => expect(statValues().Masuk).toBe("6"));
    expect(monthSelect()).toHaveValue("11");
  });

  it("refreshes the six-year window and the live current period when the prerendered year is stale", async () => {
    vi.setSystemTime(new Date("2027-02-10T10:00:00+08:00"));
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rowsFor("2027-02", "pidana", 5) }));
    // Simulates a page prerendered in 2026-10 but hydrated after the year
    // rolled over: the window refreshes on the client and the stale fallback
    // period is refetched as the live current one.
    renderWidget({ groups: { keys: [], stats: {} }, currentPeriod: "2026-10" });

    await waitFor(() => expect(statValues()).toEqual({ Masuk: "5", "Belum Diminutasi": "0", Sisa: "5" }));
    expect(fetchMock.mock.calls[0]?.[0]).toContain("period=2027-02");
    expect(screen.getByText("Periode: Februari 2027")).toBeInTheDocument();
    const yearOptions = Array.from(yearSelect().querySelectorAll("option")).map((option) => option.textContent);
    expect(yearOptions).toEqual(["2027", "2026", "2025", "2024", "2023", "2022"]);
  });

  it("completes its initial fetch when React StrictMode restarts effects", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: rowsFor("2026-10", "perdata", 4) }));
    render(
      <StrictMode>
        <HomeStatistics groups={{ keys: [], stats: {} }} currentPeriod="2026-10" />
      </StrictMode>,
    );
    await waitFor(() => expect(statValues().Masuk).toBe("4"));
    expect(screen.queryByText("Memuat statistik perkara…")).not.toBeInTheDocument();
  });

  it("adopts a refreshed server payload for the same period", () => {
    const { rerender } = renderWidget();
    expect(statValues().Masuk).toBe("12");

    // The homepage is ISR-revalidated: a new payload can arrive for an already
    // mounted widget, which used to keep the figures it booted with.
    const refreshed: GroupedStats = {
      keys: ["pidana"],
      stats: {
        pidana: [
          stat({ case_type: "pidana", classification: "Perkara Pidana Biasa", perkara_masuk: 40, sisa: 31 }),
        ],
      },
    };
    rerender(<HomeStatistics groups={refreshed} currentPeriod="2026-10" />);

    expect(statValues().Masuk).toBe("40");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps a fetched period when the parent rebuilds an equal payload", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: rowsFor("2026-10", "perdata", 4) }));
    const { rerender } = render(
      <HomeStatistics groups={{ keys: [], stats: {} }} currentPeriod="2026-10" />,
    );
    await waitFor(() => expect(statValues().Masuk).toBe("4"));

    // Same content, fresh object identity: neither re-adopted nor refetched.
    rerender(<HomeStatistics groups={{ keys: [], stats: {} }} currentPeriod="2026-10" />);

    expect(statValues().Masuk).toBe("4");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not let a late fetch response overwrite fresher props", async () => {
    const pending = Promise.withResolvers<unknown>();
    fetchMock.mockImplementationOnce(() => pending.promise);

    const { rerender } = render(
      <HomeStatistics groups={{ keys: [], stats: {} }} currentPeriod="2026-10" />,
    );
    expect(screen.getByText("Memuat statistik perkara…")).toBeInTheDocument();

    const fresh: GroupedStats = {
      keys: ["pidana"],
      stats: {
        pidana: [
          stat({ case_type: "pidana", classification: "Perkara Pidana Biasa", perkara_masuk: 40, sisa: 31 }),
        ],
      },
    };
    rerender(<HomeStatistics groups={fresh} currentPeriod="2026-10" />);
    expect(statValues().Masuk).toBe("40");

    // The request began before the payload arrived. Its older figures belong to
    // the superseded props and must never replace the fresher ones.
    await act(async () => {
      pending.resolve(jsonResponse({ data: rowsFor("2026-10", "perdata", 4) }));
      await Promise.resolve();
    });

    expect(statValues().Masuk).toBe("40");
  });

  it("refetches when the clock crosses into a new month", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: rowsFor("2026-10", "perdata", 4) }));
    render(<HomeStatistics groups={{ keys: [], stats: {} }} currentPeriod="2026-10" />);
    await waitFor(() => expect(statValues().Masuk).toBe("4"));

    fetchMock.mockResolvedValue(jsonResponse({ data: rowsFor("2026-11", "perdata", 9) }));
    vi.setSystemTime(new Date("2026-11-01T00:30:00+08:00"));
    // The widget re-reads the WITA period on focus; the settled request for the
    // old period must not count as covering the new one.
    fireEvent.focus(window);

    await waitFor(() => expect(statValues().Masuk).toBe("9"));
    expect(screen.getByText("Periode: November 2026")).toBeInTheDocument();
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls.some((url) => url.includes("period=2026-11"))).toBe(true);
  });

  it("stops loading and offers a retry when the request never settles", async () => {
    vi.useFakeTimers();
    // A real fetch rejects on abort; the mock has to honour the signal or the
    // deadline would have nothing to act on.
    fetchMock.mockImplementationOnce(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    render(<HomeStatistics groups={{ keys: [], stats: {} }} currentPeriod="2026-10" />);
    expect(screen.getByText("Memuat statistik perkara…")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(15_000);
      await Promise.resolve();
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat statistik perkara.");
    expect(screen.getByRole("button", { name: "Coba Lagi" })).toBeInTheDocument();
  });

  it("aborts the in-flight request when the widget unmounts", async () => {
    const pending = Promise.withResolvers<unknown>();
    fetchMock.mockImplementationOnce(() => pending.promise);
    const { unmount } = renderWidget();

    fireEvent.change(monthSelect(), { target: { value: "1" } });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const signal = init.signal;

    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
