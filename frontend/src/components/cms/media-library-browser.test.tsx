import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { adminList } from "@/lib/cms-admin-client";

import { MediaLibraryBrowser } from "./media-library-browser";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

vi.mock("@/lib/cms-admin-client", () => ({ adminList: vi.fn() }));

function response(name: string) {
  const file: AdminMediaFile = {
    id: 1, filename: name, original_name: name, mime_type: "image/png", size: 100,
    disk: "public", path: name, url: `/storage/${name}`, is_favorite: false,
    uploaded_by: null, created_at: "2026-10-26", updated_at: "2026-10-26",
  };
  return { data: [file], meta: { current_page: 1, last_page: 1, per_page: 24, total: 1 } };
}

describe("MediaLibraryBrowser sessions", () => {
  beforeEach(() => vi.mocked(adminList).mockReset());
  afterEach(cleanup);

  it("ignores a response from the previous filter session", async () => {
    let finishOld!: (value: ReturnType<typeof response>) => void;
    vi.mocked(adminList).mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }))
      .mockResolvedValue(response("new.png"));
    const props = { open: true, onOpenChange: vi.fn(), onSelect: vi.fn() };
    const { rerender } = render(<MediaLibraryBrowser {...props} filterType="image" />);
    rerender(<MediaLibraryBrowser {...props} filterType="all" />);
    await screen.findByText("new.png");
    await act(async () => finishOld(response("stale.png")));
    expect(screen.queryByText("stale.png")).not.toBeInTheDocument();
    expect(screen.getByText("new.png")).toBeInTheDocument();
  });

  it("debounces search and clears it when reopened", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(adminList).mockResolvedValue({ data: [], meta: { last_page: 1 } });
      const props = { onOpenChange: vi.fn(), onSelect: vi.fn() };
      const { rerender } = render(<MediaLibraryBrowser {...props} open />);
      await act(async () => {});
      fireEvent.change(screen.getByPlaceholderText("Cari berkas..."), { target: { value: "query" } });
      await act(async () => vi.advanceTimersByTimeAsync(299));
      expect(adminList).not.toHaveBeenCalledWith("admin/media-files", expect.objectContaining({ search: "query" }));
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(adminList).toHaveBeenLastCalledWith("admin/media-files", expect.objectContaining({ search: "query", page: 1 }));
      rerender(<MediaLibraryBrowser {...props} open={false} />);
      rerender(<MediaLibraryBrowser {...props} open />);
      await act(async () => {});
      expect(screen.getByPlaceholderText("Cari berkas...")).toHaveValue("");
    } finally {
      vi.useRealTimers();
    }
  });
});
