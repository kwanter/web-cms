import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
}));

import { ScheduleScreen } from "./schedule-screen";

import type { ScheduleScreenData } from "@/lib/cms-types";

afterEach(cleanup);

const base: ScheduleScreenData = {
  breadcrumb: "Jadwal Sidang",
  title: "Jadwal sidang",
  description: "Jadwal persidangan yang tersinkron.",
  date: "",
  keyword: "",
  hasFilters: false,
  items: [],
  pagination: null,
};

describe("ScheduleScreen pagination", () => {
  it("offers a way back when the page slice is empty but pages exist", () => {
    render(
      <ScheduleScreen
        data={{ ...base, pagination: { currentPage: 3, lastPage: 3, perPage: 10, total: 24 } }}
      />,
    );

    // The body is honestly empty...
    expect(screen.getByText(/Belum ada jadwal sidang/)).toBeTruthy();
    // ...and the reader can still leave the page.
    expect(screen.getByRole("link", { name: /Sebelumnya/ })).toBeTruthy();
  });

  it("hides pagination when there is only one page", () => {
    render(
      <ScheduleScreen
        data={{ ...base, pagination: { currentPage: 1, lastPage: 1, perPage: 10, total: 3 } }}
      />,
    );

    expect(screen.queryByRole("link", { name: /Sebelumnya/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Berikutnya/ })).toBeNull();
  });

  it("keeps the filtered empty message when filters are active", () => {
    render(
      <ScheduleScreen
        data={{
          ...base,
          hasFilters: true,
          keyword: "pidana",
          pagination: { currentPage: 1, lastPage: 1, perPage: 10, total: 0 },
        }}
      />,
    );

    expect(screen.getByText(/Tidak ada jadwal sidang yang cocok/)).toBeTruthy();
  });
});
