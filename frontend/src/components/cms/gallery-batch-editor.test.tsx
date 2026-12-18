import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    adminFormRequest: vi.fn(),
    adminRequest: vi.fn(),
    uploadFileChunked: vi.fn(),
  };
});

const libraryImage = vi.hoisted(() => ({
  id: 55,
  filename: "court.jpg",
  original_name: "court.jpg",
  mime_type: "image/jpeg",
  size: 2048,
  disk: "public",
  path: "media/court.jpg",
  url: "/storage/media/court.jpg",
  is_favorite: false,
  uploaded_by: null,
  created_at: "2026-10-16T00:00:00.000Z",
  updated_at: "2026-10-16T00:00:00.000Z",
}));

vi.mock("@/components/cms/media-library-browser", () => ({
  MediaLibraryBrowser: ({
    open,
    onSelect,
  }: {
    open: boolean;
    onSelect: (file: typeof libraryImage) => void;
  }) =>
    open ? (
      <button type="button" onClick={() => onSelect(libraryImage)}>
        Select test library image
      </button>
    ) : null,
}));

import {
  adminFormRequest,
  adminRequest,
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  uploadFileChunked,
} from "@/lib/cms-admin-client";

import GalleryBatchEditor from "./gallery-batch-editor";

function localImage(name: string) {
  return new File(["image-bytes"], name, { type: "image/png" });
}

describe("GalleryBatchEditor local preview lifetime", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let minted = 0;

  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminFormRequest).mockReset();
    vi.mocked(adminRequest).mockReset();
    vi.mocked(uploadFileChunked).mockReset();
    minted = 0;
    createObjectURL = vi.fn(() => {
      minted += 1;
      return `blob:batch-${minted}`;
    });
    revokeObjectURL = vi.fn();
    Object.defineProperty(window.URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
  });
  afterEach(cleanup);

  it("previews each locally picked image from one minted URL", async () => {
    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    await user.upload(screen.getByLabelText("Tambah File"), [
      localImage("a.png"),
      localImage("b.png"),
    ]);

    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(screen.getByAltText("a.png")).toHaveAttribute("src", "blob:batch-1");
    expect(screen.getByAltText("b.png")).toHaveAttribute("src", "blob:batch-2");
  });

  it("removing a library item never revokes its server URL", async () => {
    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    await user.upload(screen.getByLabelText("Tambah File"), localImage("a.png"));
    await user.click(screen.getByRole("button", { name: "Tambah dari Perpustakaan" }));
    await user.click(screen.getByRole("button", { name: "Select test library image" }));

    expect(screen.getByAltText("court.jpg")).toHaveAttribute(
      "src",
      "/storage/media/court.jpg",
    );
    await user.click(screen.getAllByTitle("Hapus")[1]);

    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("Hapus Semua revokes only the locally minted URLs", async () => {
    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    await user.upload(screen.getByLabelText("Tambah File"), localImage("a.png"));
    await user.click(screen.getByRole("button", { name: "Tambah dari Perpustakaan" }));
    await user.click(screen.getByRole("button", { name: "Select test library image" }));
    await user.click(screen.getByRole("button", { name: "Hapus Semua" }));

    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:batch-1");
    expect(screen.queryByAltText("a.png")).not.toBeInTheDocument();
    expect(screen.queryByAltText("court.jpg")).not.toBeInTheDocument();
  });

  it("unmounting the editor revokes the local previews it still holds", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<GalleryBatchEditor />);

    await user.upload(screen.getByLabelText("Tambah File"), localImage("a.png"));
    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:batch-1");
  });

  it("still uploads locally picked images through the batch endpoint", async () => {
    vi.mocked(adminFormRequest).mockResolvedValue({ data: [] });

    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    await user.type(screen.getByLabelText(/Judul/), "Galeri Kegiatan");
    await user.upload(screen.getByLabelText("Tambah File"), localImage("a.png"));
    await user.click(screen.getByRole("button", { name: /Simpan/ }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const [path, options] = vi.mocked(adminFormRequest).mock.calls[0] as unknown as [
      string,
      { method?: string; formData?: FormData },
    ];
    expect(path).toBe("admin/gallery/batch");
    expect(options.method).toBe("POST");
    expect(options.formData?.get("title")).toBe("Galeri Kegiatan");
    expect(options.formData?.getAll("files[]")).toHaveLength(1);
  });

  it("still creates library picks one by one with media_file_id", async () => {
    vi.mocked(adminRequest).mockResolvedValue({ data: {} });

    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    await user.type(screen.getByLabelText(/Judul/), "Galeri Perpustakaan");
    await user.click(screen.getByRole("button", { name: "Tambah dari Perpustakaan" }));
    await user.click(screen.getByRole("button", { name: "Select test library image" }));
    await user.click(screen.getByRole("button", { name: /Simpan/ }));

    await waitFor(() => expect(adminRequest).toHaveBeenCalledTimes(1));
    const [path, options] = vi.mocked(adminRequest).mock.calls[0] as unknown as [
      string,
      { method?: string; body?: Record<string, unknown> },
    ];
    expect(path).toBe("admin/gallery");
    expect(options.body?.media_file_id).toBe(55);
    expect(adminFormRequest).not.toHaveBeenCalled();
  });

  it("sends one batch when Simpan is clicked twice before the first settles", async () => {
    const pending = Promise.withResolvers<unknown>();
    vi.mocked(adminFormRequest).mockReturnValue(pending.promise as Promise<never>);

    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    await user.type(screen.getByLabelText(/Judul/), "Galeri Ganda");
    await user.upload(screen.getByLabelText("Tambah File"), localImage("a.png"));

    // Two clicks in one task, dispatched directly: the button is not disabled
    // yet when the second fires, so only the synchronous guard can stop it.
    const submit = screen.getByRole("button", { name: /Simpan/ });
    act(() => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });

    expect(adminFormRequest).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ data: [] });
      await pending.promise;
    });
    await waitFor(() => expect(pushMock).toHaveBeenCalledTimes(1));
  });

  it("uploads large batch files sequentially via chunked upload and creates gallery items", async () => {
    vi.mocked(uploadFileChunked).mockResolvedValue({
      id: 301,
      filename: "clip.mp4",
      original_name: "clip.mp4",
      mime_type: "video/mp4",
      size: CHUNK_UPLOAD_THRESHOLD_BYTES + 100,
      disk: "public",
      path: "media/clip.mp4",
      url: "/storage/media/clip.mp4",
      is_favorite: false,
      uploaded_by: 1,
      created_at: "2026-12-18T00:00:00Z",
      updated_at: "2026-12-18T00:00:00Z",
    });
    vi.mocked(adminRequest).mockResolvedValue({ data: {} });

    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    const bigVideo = new File(["video"], "clip.mp4", { type: "video/mp4" });
    Object.defineProperty(bigVideo, "size", {
      value: CHUNK_UPLOAD_THRESHOLD_BYTES + 100,
    });

    await user.type(screen.getByLabelText(/Judul/), "Batch Besar");
    await user.upload(screen.getByLabelText("Tambah File"), bigVideo);
    await user.click(screen.getByRole("button", { name: /Simpan/ }));

    await waitFor(() => expect(uploadFileChunked).toHaveBeenCalledTimes(1));
    expect(uploadFileChunked).toHaveBeenCalledWith(
      bigVideo,
      expect.objectContaining({ context: "gallery_batch" }),
    );
    await waitFor(() => expect(adminRequest).toHaveBeenCalledTimes(1));
    expect(adminRequest).toHaveBeenCalledWith(
      "admin/gallery",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          media_type: "video_upload",
          media_file_id: 301,
        }),
      }),
    );
    expect(adminFormRequest).not.toHaveBeenCalled();
  });

  it("rejects oversized files above 100 MiB client-side", async () => {
    const user = userEvent.setup();
    render(<GalleryBatchEditor />);

    const hugeFile = new File(["x"], "huge.mp4", { type: "video/mp4" });
    Object.defineProperty(hugeFile, "size", {
      value: MAX_MEDIA_UPLOAD_BYTES + 1,
    });

    await user.type(screen.getByLabelText(/Judul/), "Batch Oversize");
    await user.upload(screen.getByLabelText("Tambah File"), hugeFile);
    await user.click(screen.getByRole("button", { name: /Simpan/ }));

    expect(await screen.findByText(/melebihi batas maksimal 100 MB/i)).toBeInTheDocument();
    expect(uploadFileChunked).not.toHaveBeenCalled();
    expect(adminFormRequest).not.toHaveBeenCalled();
  });
});
