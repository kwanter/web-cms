import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  bulkForceDeleteMediaFilesMock,
  bulkForceDeleteGalleryItemsMock,
  bulkRestoreMediaFilesMock,
  toastMock,
  hasRoleMock,
} = vi.hoisted(() => ({
  bulkForceDeleteMediaFilesMock: vi.fn(),
  bulkForceDeleteGalleryItemsMock: vi.fn(),
  bulkRestoreMediaFilesMock: vi.fn(),
  toastMock: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  hasRoleMock: vi.fn(() => true),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );

  return {
    ...actual,
    bulkForceDeleteMediaFiles: bulkForceDeleteMediaFilesMock,
    bulkForceDeleteGalleryItems: bulkForceDeleteGalleryItemsMock,
    // The bug: the grid used to call this with an empty id list and report
    // success without deleting anything.
    bulkRestoreMediaFiles: bulkRestoreMediaFilesMock,
  };
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: hasRoleMock }),
}));

vi.mock("sonner", () => ({ toast: toastMock }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { TrashGrid } from "./trash-grid";

import type { TrashItemSource } from "./trash-card";


// Same numeric id on both items: selection must be type-scoped, or selecting
// media file #7 would also select gallery item #7.
const mediaItem: TrashItemSource = {
  type: "media_file",
  data: {
    id: 7,
    filename: "igexport-DXB0K7HAQKX.mp4",
    original_name: "igexport-DXB0K7HAQKX.mp4",
    mime_type: "video/mp4",
    size: 2048,
    disk: "public",
    path: "media/igexport-DXB0K7HAQKX.mp4",
    url: "https://example.test/media/igexport-DXB0K7HAQKX.mp4",
    is_favorite: false,
    uploaded_by: 1,
    deleted_at: "2026-01-02T00:00:00Z",
    trash_expires_at: "2026-02-01T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
  },
};

const galleryItem: TrashItemSource = {
  type: "gallery_item",
  data: {
    id: 7,
    title: "Foto Kegiatan",
    media_type: "image",
    file_path: "gallery/foto-kegiatan.jpg",
    disk: "public",
    thumbnail_path: null,
    embed_url: null,
    source_post_id: null,
    is_featured: false,
    is_active: true,
    published_at: null,
    sort_order: 0,
    media_file_id: null,
    url: "https://example.test/gallery/foto-kegiatan.jpg",
    mime_type: "image/jpeg",
    size: 4096,
    deleted_at: "2026-01-03T00:00:00Z",
    trash_expires_at: "2026-02-02T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-03T00:00:00Z",
  },
};

/** Select the checkbox at `index`, open the confirm dialog, confirm. */
async function selectAndConfirm(index: number) {
  const user = userEvent.setup();
  await user.click(screen.getAllByRole("checkbox")[index]);
  await user.click(screen.getByRole("button", { name: "Hapus Permanen" }));

  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Hapus Permanen" }));
}

describe("TrashGrid permanent delete", () => {
  beforeEach(() => {
    bulkForceDeleteMediaFilesMock.mockReset().mockResolvedValue({ deleted: 1, protected: [] });
    bulkForceDeleteGalleryItemsMock.mockReset().mockResolvedValue({ deleted: 1, protected: 0 });
    bulkRestoreMediaFilesMock.mockReset().mockResolvedValue({ restored: 0 });
    toastMock.success.mockReset();
    toastMock.warning.mockReset();
    toastMock.error.mockReset();
    toastMock.info.mockReset();
    hasRoleMock.mockReset().mockReturnValue(true);
  });
  afterEach(cleanup);

  it("force-deletes only the selected media file, not the same-numbered gallery item", async () => {
    const onRefresh = vi.fn();
    render(<TrashGrid items={[mediaItem, galleryItem]} onRefresh={onRefresh} />);

    await selectAndConfirm(0);

    await waitFor(() => expect(bulkForceDeleteMediaFilesMock).toHaveBeenCalledWith([7]));
    expect(bulkForceDeleteGalleryItemsMock).not.toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(toastMock.success).toHaveBeenCalledWith("1 item dihapus permanen");
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("force-deletes only the selected gallery item", async () => {
    const onRefresh = vi.fn();
    render(<TrashGrid items={[mediaItem, galleryItem]} onRefresh={onRefresh} />);

    await selectAndConfirm(1);

    await waitFor(() => expect(bulkForceDeleteGalleryItemsMock).toHaveBeenCalledWith([7]));
    expect(bulkForceDeleteMediaFilesMock).not.toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("never reports success without a real delete request", async () => {
    const onRefresh = vi.fn();
    render(<TrashGrid items={[mediaItem]} onRefresh={onRefresh} />);

    await selectAndConfirm(0);

    await waitFor(() => expect(bulkForceDeleteMediaFilesMock).toHaveBeenCalledTimes(1));
    expect(bulkRestoreMediaFilesMock).not.toHaveBeenCalled();
  });

  it("warns instead of claiming success when the server kept protected files", async () => {
    bulkForceDeleteMediaFilesMock.mockResolvedValue({ deleted: 0, protected: [7] });
    const onRefresh = vi.fn();
    render(<TrashGrid items={[mediaItem]} onRefresh={onRefresh} />);

    await selectAndConfirm(0);

    await waitFor(() => expect(toastMock.warning).toHaveBeenCalledTimes(1));
    expect(toastMock.warning.mock.calls[0][0]).toContain("masih dipakai");
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("force-deletes a single card after confirming, without touching the other card", async () => {
    const onRefresh = vi.fn();
    render(<TrashGrid items={[mediaItem, galleryItem]} onRefresh={onRefresh} />);

    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Hapus Selamanya" })[0]);

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/igexport-DXB0K7HAQKX/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Hapus Permanen" }));

    await waitFor(() => expect(bulkForceDeleteMediaFilesMock).toHaveBeenCalledWith([7]));
    expect(bulkForceDeleteGalleryItemsMock).not.toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(toastMock.success).toHaveBeenCalledWith("1 item dihapus permanen");
  });

  it("does not delete a card until the confirmation is accepted", async () => {
    render(<TrashGrid items={[mediaItem]} onRefresh={vi.fn()} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Hapus Selamanya" }));

    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Batal" }));

    expect(bulkForceDeleteMediaFilesMock).not.toHaveBeenCalled();
  });

  it("hides the selection and permanent-delete controls from staff_humas", () => {
    hasRoleMock.mockReturnValue(false);
    render(<TrashGrid items={[mediaItem, galleryItem]} onRefresh={vi.fn()} />);

    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Hapus Permanen" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hapus Selamanya" })).toBeNull();
    expect(screen.queryByText(/Pilih item untuk menghapus/)).toBeNull();
    // Restore stays available to both roles.
    expect(screen.getAllByRole("button", { name: "Pulihkan" })).toHaveLength(2);
  });

  it("sends one purge when the confirm button is clicked twice in one task", async () => {
    const pending = Promise.withResolvers<{ deleted: number; protected: number[] }>();
    bulkForceDeleteMediaFilesMock.mockReturnValue(pending.promise);
    const onRefresh = vi.fn();
    render(<TrashGrid items={[mediaItem]} onRefresh={onRefresh} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Hapus Selamanya" }));
    const dialog = await screen.findByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Hapus Permanen" });

    // Both clicks land before the disabled state re-renders.
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(bulkForceDeleteMediaFilesMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ deleted: 1, protected: [] });
      await pending.promise;
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
