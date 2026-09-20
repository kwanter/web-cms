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
    adminFormRequest: vi.fn(),
    adminShow: vi.fn(),
    adminUpdate: vi.fn(),
  };
});

import {
  adminCreate,
  adminFormRequest,
  adminShow,
  adminUpdate,
} from "@/lib/cms-admin-client";

import GalleryEditor from "./gallery-editor";

import type { AdminGalleryItem } from "@/lib/cms-admin-types";

const gallery: AdminGalleryItem = {
  id: 21,
  title: "Galeri Kegiatan",
  media_type: "image",
  file_path: "gallery/kegiatan.jpg",
  disk: "public",
  thumbnail_path: null,
  embed_url: null,
  source_post_id: null,
  is_featured: false,
  is_active: true,
  published_at: null,
  sort_order: 0,
  media_file_id: null,
  url: "https://backend.example.test/storage/gallery/kegiatan.jpg",
  mime_type: "image/jpeg",
  size: 12345,
  deleted_at: null,
  trash_expires_at: null,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("GalleryEditor", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminFormRequest).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
  });
  afterEach(cleanup);

  it("edit mode: loads the gallery item and renders a loaded value in its input", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: gallery });

    render(<GalleryEditor galleryId={gallery.id} />);

    await waitFor(() =>
      expect(adminShow).toHaveBeenCalledWith("admin/gallery", gallery.id),
    );
    expect(await screen.findByLabelText("Judul")).toHaveValue(
      "Galeri Kegiatan",
    );
  });

  it("create mode: empty title blocks submit with client validation copy and no write call", async () => {
    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Judul harus diisi")).toBeInTheDocument();
    expect(adminCreate).not.toHaveBeenCalled();
    expect(adminUpdate).not.toHaveBeenCalled();
    expect(adminFormRequest).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("edit mode: submitting an unchanged form updates the record and redirects", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: gallery });
    vi.mocked(adminUpdate).mockResolvedValue({ data: gallery });

    const user = userEvent.setup();
    render(<GalleryEditor galleryId={gallery.id} />);

    await screen.findByLabelText("Judul");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdate).toHaveBeenCalledWith("admin/gallery", gallery.id, {
        title: "Galeri Kegiatan",
        media_type: "image",
        embed_url: "",
        is_active: true,
        sort_order: 0,
      }),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/gallery");
  });
});
