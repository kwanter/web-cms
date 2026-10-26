import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getRssFeed } from "@/lib/cms-browser-client";

import { RssSidebarWidget } from "./rss-sidebar-widget";

vi.mock("@/lib/cms-browser-client", () => ({ getRssFeed: vi.fn() }));

const emptyFeed = { data: [], meta: { total: 0, per_page: 5, current_page: 1, last_page: 1, has_more: false } };

describe("RssSidebarWidget request lifecycle", () => {
  beforeEach(() => vi.mocked(getRssFeed).mockReset());
  afterEach(cleanup);

  it("shows initial loading, then retries a failed request without leaving the error visible", async () => {
    let finishRetry!: (value: typeof emptyFeed) => void;
    vi.mocked(getRssFeed).mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
    render(<RssSidebarWidget />);
    expect(screen.getByLabelText("Memuat...")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Coba Lagi" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Memuat...")).toBeInTheDocument();
    finishRetry(emptyFeed);
    expect(await screen.findByText("Belum ada pengumuman.")).toBeInTheDocument();
    expect(getRssFeed).toHaveBeenCalledTimes(2);
    expect(getRssFeed).toHaveBeenLastCalledWith({ page: 1, per_page: 5 });
  });

  it("loads the requested page after pagination", async () => {
    vi.mocked(getRssFeed).mockResolvedValueOnce({
      data: [{ id: 1, title: "First announcement", source_name: "Badilum", link_url: "https://example.org/one", summary: null, published_at: null }],
      meta: { ...emptyFeed.meta, total: 6, last_page: 2, has_more: true },
    }).mockResolvedValueOnce(emptyFeed);
    render(<RssSidebarWidget />);
    await screen.findByText("First announcement");
    fireEvent.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
    await waitFor(() => expect(getRssFeed).toHaveBeenLastCalledWith({ page: 2, per_page: 5 }));
    expect(await screen.findByText("Belum ada pengumuman.")).toBeInTheDocument();
  });
});
