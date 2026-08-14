import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/cms/dashboard/gallery",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: () => true }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminList: vi.fn(),
    softDeleteGalleryItem: vi.fn(),
    forceDeleteGalleryItem: vi.fn(),
  };
});

import {
  adminList,
  softDeleteGalleryItem,
  forceDeleteGalleryItem,
} from "@/lib/cms-admin-client";

import GalleryPage from "./page";

import type { AdminGalleryItem } from "@/lib/cms-admin-types";

const item: AdminGalleryItem = {
  id: 5,
  title: "Dokumentasi Sidang Keliling",
  media_type: "image",
  file_path: "gallery/sidang.jpg",
  disk: "public",
  thumbnail_path: "gallery/sidang.jpg",
  embed_url: null,
  source_post_id: null,
  is_featured: false,
  is_active: true,
  published_at: null,
  sort_order: 1,
  media_file_id: null,
  url: "/storage/gallery/sidang.jpg",
  mime_type: "image/jpeg",
  size: 1024,
  deleted_at: null,
  trash_expires_at: null,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminGalleryItem[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 12, total: data.length },
});

describe("GalleryPage", () => {
  beforeEach(() => {
    vi.mocked(adminList).mockReset();
    vi.mocked(softDeleteGalleryItem).mockReset();
    vi.mocked(forceDeleteGalleryItem).mockReset();
  });
  afterEach(cleanup);

  it("loads gallery items from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([item]));

    render(<GalleryPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/gallery",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect(await screen.findByText(item.title)).toBeInTheDocument();
  });

  it("moves an item to trash through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([item]));
    vi.mocked(softDeleteGalleryItem).mockResolvedValue({
      message: "ok",
      trash_expires_at: "2026-09-01T00:00:00.000Z",
    });

    const user = userEvent.setup();
    render(<GalleryPage />);

    // GalleryCard renders a delete trigger; open the dialog and confirm.
    const deleteTrigger = await screen.findByRole("button", { name: /hapus/i });
    await user.click(deleteTrigger);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /pindahkan ke sampah/i }));

    await waitFor(() => expect(softDeleteGalleryItem).toHaveBeenCalledWith(item.id));
    expect(forceDeleteGalleryItem).not.toHaveBeenCalled();
  });

  it("renders the error state when the fetch fails", async () => {
    vi.mocked(adminList).mockRejectedValue(new Error("HTTP 500"));

    render(<GalleryPage />);

    expect(await screen.findByText(/gagal memuat/i)).toBeInTheDocument();
  });
});
