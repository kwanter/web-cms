import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AdminListShell } from "./admin-list-shell";

const base = {
  title: "Berita",
  countLabel: "3 berita total",
  createHref: "/cms/dashboard/posts/new",
  createLabel: "Tulis Berita",
  loading: false,
  isEmpty: false,
  emptyTitle: "Tidak ada berita",
  emptyHint: "Coba ubah filter pencarian",
  columns: 1,
  tableHead: <tr data-testid="head" />,
  rows: <tr data-testid="row"><td>Row A</td></tr>,
  cards: <div data-testid="card">Card A</div>,
};

describe("AdminListShell", () => {
  afterEach(cleanup);

  it("renders skeletons and hides content while loading", () => {
    const { container } = render(<AdminListShell {...base} loading />);

    // 5 desktop skeleton rows + 4 mobile cards × 2 bars each.
    expect(container.querySelectorAll(".animate-pulse").length).toBe(13);
    expect(screen.queryByTestId("row")).toBeNull();
    expect(screen.queryByTestId("card")).toBeNull();
    expect(screen.queryByText("Tidak ada berita")).toBeNull();
  });

  it("renders the standardized empty state when isEmpty", () => {
    render(<AdminListShell {...base} isEmpty />);

    expect(screen.getAllByText("Tidak ada berita").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Coba ubah filter pencarian").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("row")).toBeNull();
  });

  it("renders header, rows, cards, pagination and overlay when populated", () => {
    render(
      <AdminListShell
        {...base}
        pagination={<div data-testid="pager" />}
        overlay={<div data-testid="overlay" />}
      />,
    );

    expect(screen.getByText("Berita")).toBeInTheDocument();
    expect(screen.getByText("3 berita total")).toBeInTheDocument();
    const createLink = screen.getByRole("link", { name: /tulis berita/i });
    expect(createLink).toHaveAttribute("href", "/cms/dashboard/posts/new");
    // The create control must be a real link — no <button> nested inside <a>.
    expect(createLink.querySelector("button")).toBeNull();
    expect(screen.getAllByTestId("row").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("card").length).toBeGreaterThan(0);
    expect(screen.getByTestId("pager")).toBeInTheDocument();
    expect(screen.getByTestId("overlay")).toBeInTheDocument();
  });

  it("shows the error banner without the empty state when the fetch fails", () => {
    render(<AdminListShell {...base} error="Gagal memuat berita" isEmpty />);

    expect(screen.getByText("Gagal memuat berita")).toBeInTheDocument();
    expect(screen.queryByText("Tidak ada berita")).toBeNull();
    expect(screen.queryByText("Coba ubah filter pencarian")).toBeNull();
  });

  it("renders the desktop table with fixed layout to prevent horizontal overflow", () => {
    render(<AdminListShell {...base} />);

    expect(screen.getByRole("table")).toHaveClass("table-fixed", "w-full");
  });
});
