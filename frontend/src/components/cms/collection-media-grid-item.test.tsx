import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CollectionMediaGridItem } from "@/components/cms/collection-media-grid-item";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

const file: AdminMediaFile = {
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

afterEach(cleanup);

describe("CollectionMediaGridItem permissions", () => {
  it("hides the remove action when the collection is read-only", () => {
    render(<CollectionMediaGridItem file={file} onRemove={undefined} />);

    expect(screen.getByText("Kegiatan.jpg")).toBeInTheDocument();
    expect(screen.queryByTitle("Hapus dari koleksi")).not.toBeInTheDocument();
  });

  it("keeps the remove action when the user can manage collections", () => {
    render(<CollectionMediaGridItem file={file} onRemove={vi.fn()} />);

    expect(screen.getByTitle("Hapus dari koleksi")).toBeInTheDocument();
  });
});
