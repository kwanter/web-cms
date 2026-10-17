import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isAdminIt: false,
  media: null as unknown,
  resource: null as unknown,
  removeMedia: vi.fn(),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ isAdminIt: mocks.isAdminIt }),
}));

vi.mock("@/hooks/use-admin-resource", () => ({
  useAdminResource: () => ({ data: mocks.resource, loading: false }),
}));

vi.mock("@/hooks/use-collection-media", () => ({
  useCollectionMedia: () => ({
    mediaResult: mocks.media,
    currentPage: 1,
    fetchMedia: vi.fn(),
    removeMedia: mocks.removeMedia,
  }),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "12" }),
  useRouter: () => ({ push: vi.fn() }),
}));

import CollectionDetailPage from "./page";

import type { AdminCollection, AdminMediaFile, AdminPaginatedResponse } from "@/lib/cms-admin-types";

const collection: AdminCollection = {
  id: 12,
  name: "Dokumentasi Humas",
  slug: "dokumentasi-humas",
  description: "File kegiatan",
  created_by: 2,
  media_count: 1,
  created_at: "2026-10-17T00:00:00.000Z",
  updated_at: "2026-10-17T00:00:00.000Z",
};

const mediaFile: AdminMediaFile = {
  id: 42,
  filename: "photo.jpg",
  original_name: "Kegiatan.jpg",
  mime_type: "image/jpeg",
  size: 1024,
  disk: "public",
  path: "media/photo.jpg",
  url: "/storage/media/photo.jpg",
  is_favorite: false,
  uploaded_by: 2,
  created_at: "2026-10-17T00:00:00.000Z",
  updated_at: "2026-10-17T00:00:00.000Z",
  is_image: true,
};

const media: AdminPaginatedResponse<AdminMediaFile> = {
  data: [mediaFile],
  meta: { current_page: 1, last_page: 1, per_page: 24, total: 1 },
};

afterEach(cleanup);

describe("CollectionDetailPage permissions", () => {
  beforeEach(() => {
    mocks.isAdminIt = false;
    mocks.resource = { collection, media };
    mocks.media = media;
    mocks.removeMedia.mockReset();
  });

  it("shows collection contents without mutation controls for staff", () => {
    render(<CollectionDetailPage />);

    expect(screen.getByRole("heading", { name: "Dokumentasi Humas" })).toBeInTheDocument();
    expect(screen.getByText("Kegiatan.jpg")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hapus" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tambah File" })).not.toBeInTheDocument();
    expect(screen.queryByTitle("Hapus dari koleksi")).not.toBeInTheDocument();
  });

  it("keeps collection mutation controls for admin_it", () => {
    mocks.isAdminIt = true;

    render(<CollectionDetailPage />);

    expect(screen.getByRole("link", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hapus" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tambah File" })).toBeInTheDocument();
    expect(screen.getByTitle("Hapus dari koleksi")).toBeInTheDocument();
  });
});
