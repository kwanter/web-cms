import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CollectionGrid } from "@/components/cms/collection-grid";

import type { AdminCollection, AdminPaginatedResponse } from "@/lib/cms-admin-types";

const collection: AdminCollection = {
  id: 12,
  name: "Dokumentasi Humas",
  slug: "dokumentasi-humas",
  description: null,
  created_by: 2,
  media_count: 1,
  created_at: "2026-10-17T00:00:00.000Z",
  updated_at: "2026-10-17T00:00:00.000Z",
};

const collections: AdminPaginatedResponse<AdminCollection> = {
  data: [collection],
  meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
};

afterEach(cleanup);

describe("CollectionGrid permissions", () => {
  it("keeps collection browsing but hides mutations for staff", () => {
    render(
      <CollectionGrid
        collections={collections}
        currentPage={1}
        search=""
        onSearchChange={() => {}}
        onPageChange={() => {}}
        canManage={false}
      />,
    );

    expect(screen.getByRole("link", { name: "Buka Koleksi" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buat Koleksi" })).not.toBeInTheDocument();
  });

  it("keeps collection mutations visible for admin_it", () => {
    render(
      <CollectionGrid
        collections={collections}
        currentPage={1}
        search=""
        onSearchChange={() => {}}
        onPageChange={() => {}}
        canManage
      />,
    );

    expect(screen.getByRole("button", { name: "Buat Koleksi" })).toBeInTheDocument();
  });
});
