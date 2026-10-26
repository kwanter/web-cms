import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  params: { id: "12" },
  resource: null as unknown,
  loading: false,
  getCollection: vi.fn(),
  updateCollection: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => mocks.params,
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/lib/cms-admin-client", () => ({
  getCollection: mocks.getCollection,
  updateCollection: mocks.updateCollection,
}));

vi.mock("@/hooks/use-admin-resource", () => ({
  useAdminResource: () => ({ data: mocks.resource, loading: mocks.loading }),
}));

import CollectionEditPage from "./page";

import type { AdminCollection } from "@/lib/cms-admin-types";

const collectionA: AdminCollection = {
  id: 12,
  name: "Dokumentasi Humas",
  slug: "dokumentasi-humas",
  description: "File kegiatan",
  created_by: 2,
  media_count: 1,
  created_at: "2026-10-17T00:00:00.000Z",
  updated_at: "2026-10-17T00:00:00.000Z",
};

const collectionB: AdminCollection = {
  id: 13,
  name: "Koleksi Arsip",
  slug: "koleksi-arsip",
  description: null,
  created_by: 2,
  media_count: 0,
  created_at: "2026-10-18T00:00:00.000Z",
  updated_at: "2026-10-18T00:00:00.000Z",
};

afterEach(cleanup);

describe("CollectionEditPage form", () => {
  beforeEach(() => {
    mocks.params = { id: "12" };
    mocks.resource = collectionA;
    mocks.loading = false;
    mocks.updateCollection.mockReset();
    mocks.push.mockReset();
    mocks.updateCollection.mockResolvedValue(undefined);
  });

  it("initializes editable fields from the loaded collection", () => {
    render(<CollectionEditPage />);

    expect(screen.getByLabelText("Nama")).toHaveValue("Dokumentasi Humas");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue("File kegiatan");
  });

  it("preserves typing when the parent rerenders with the same collection object", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CollectionEditPage />);

    await user.type(screen.getByLabelText("Nama"), " tetap");
    rerender(<CollectionEditPage />);

    expect(screen.getByLabelText("Nama")).toHaveValue("Dokumentasi Humas tetap");
  });

  it("preserves typing when the fetcher re-emits the same collection as a new object", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CollectionEditPage />);

    await user.type(screen.getByLabelText("Nama"), " tetap");

    // A refetch of the SAME collection yields a fresh object with identical
    // content; the editable text must survive it.
    mocks.resource = { ...collectionA };
    rerender(<CollectionEditPage />);

    expect(screen.getByLabelText("Nama")).toHaveValue("Dokumentasi Humas tetap");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue("File kegiatan");
  });

  it("resets editable fields when the loaded collection source changes", () => {
    const { rerender } = render(<CollectionEditPage />);

    mocks.resource = collectionB;
    rerender(<CollectionEditPage />);

    expect(screen.getByLabelText("Nama")).toHaveValue("Koleksi Arsip");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue("");
  });

  it("submits the newly loaded collection values and redirects to its detail page", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CollectionEditPage />);

    mocks.resource = collectionB;
    mocks.params = { id: "13" };
    rerender(<CollectionEditPage />);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(mocks.updateCollection).toHaveBeenCalledWith(13, {
      name: "Koleksi Arsip",
      description: undefined,
    });
    expect(mocks.push).toHaveBeenCalledWith("/cms/dashboard/collections/13");
  });
});
