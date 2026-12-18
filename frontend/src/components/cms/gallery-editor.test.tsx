import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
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
    uploadFileChunked: vi.fn(),
  };
});

vi.mock("@/lib/video-poster", () => ({
  captureVideoPoster: vi.fn(),
}));

vi.mock("@/components/cms/media-library-browser", () => ({
  MediaLibraryBrowser: ({
    open,
    onSelect,
  }: {
    open: boolean;
    onSelect: (file: import("@/lib/cms-admin-types").AdminMediaFile) => void;
  }) =>
    open ? (
      <button
        type="button"
        onClick={() =>
          onSelect({
            id: 73,
            filename: "court.mp4",
            original_name: "court.mp4",
            mime_type: "video/mp4",
            size: 1024,
            disk: "public",
            path: "media/court.mp4",
            url: "/storage/media/court.mp4",
            is_favorite: false,
            uploaded_by: null,
            created_at: "2026-10-16T00:00:00.000Z",
            updated_at: "2026-10-16T00:00:00.000Z",
          })
        }
      >
        Select test library video
      </button>
    ) : null,
}));

import {
  adminCreate,
  adminFormRequest,
  adminShow,
  adminUpdate,
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  uploadFileChunked,
} from "@/lib/cms-admin-client";
import { captureVideoPoster } from "@/lib/video-poster";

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
  const createObjectURLSpy = vi.fn(() => "blob:mock-poster-url");
  const revokeObjectURLSpy = vi.fn();

  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn() as unknown as typeof Element.prototype.scrollIntoView;
  }
  const pointerProto = Element.prototype as unknown as Record<string, unknown>;
  if (typeof pointerProto["hasPointerCapture"] !== "function") {
    pointerProto["hasPointerCapture"] = vi.fn(() => false);
  }
  if (typeof pointerProto["setPointerCapture"] !== "function") {
    pointerProto["setPointerCapture"] = vi.fn();
  }
  if (typeof pointerProto["releasePointerCapture"] !== "function") {
    pointerProto["releasePointerCapture"] = vi.fn();
  }

  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminFormRequest).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
    vi.mocked(uploadFileChunked).mockReset();
    vi.mocked(captureVideoPoster).mockReset();
    createObjectURLSpy.mockClear();
    revokeObjectURLSpy.mockClear();
    vi.stubGlobal("createObjectURL", undefined);
    Object.defineProperty(window.URL, "createObjectURL", {
      value: createObjectURLSpy,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      value: revokeObjectURLSpy,
      configurable: true,
      writable: true,
    });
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

  it("rejects an invalid YouTube source for a homepage video", async () => {
    const user = userEvent.setup();
    render(<GalleryEditor />);
    await user.type(screen.getByLabelText("Judul"), "Film");
    await user.click(screen.getByRole("combobox", { name: "Tipe Media" }));
    await user.click(await screen.findByRole("option", { name: "YouTube Embed" }));
    await user.selectOptions(screen.getByLabelText("Kategori video beranda"), "zona_integritas");
    await user.type(screen.getByLabelText("URL YouTube"), "https://example.org/watch?v=abcdefghijk");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Masukkan tautan video YouTube yang valid.")).toBeInTheDocument();
    expect(adminCreate).not.toHaveBeenCalled();
  });

  it("loads and clears a YouTube homepage category", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: {
      ...gallery, media_type: "youtube_embed", video_category: "zona_integritas", embed_url: "https://youtu.be/abcdefghijk",
    } });
    const user = userEvent.setup();
    render(<GalleryEditor galleryId={gallery.id} />);
    const category = await screen.findByLabelText("Kategori video beranda");
    expect(category).toHaveValue("zona_integritas");
    await user.selectOptions(category, "");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(adminUpdate).toHaveBeenCalledWith(
      "admin/gallery", gallery.id, expect.objectContaining({ video_category: null }),
    ));
  });

  async function selectVideoUpload(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("combobox"));
    await user.click(
      await screen.findByRole("option", { name: "Unggah Video" }),
    );
  }

  function formDataOf(mock: ReturnType<typeof vi.mocked<typeof adminFormRequest>>) {
    const options = mock.mock.calls[0]?.[1] as
      | { method?: string; formData?: FormData }
      | undefined;
    expect(options?.formData).toBeInstanceOf(FormData);
    return options!.formData!;
  }

  it("create mode: selecting a local video captures a poster, previews it, and submits file plus thumbnail_file", async () => {
    const poster = new File(["poster-bytes"], "video-poster.jpg", {
      type: "image/jpeg",
    });
    vi.mocked(captureVideoPoster).mockResolvedValue(poster);
    vi.mocked(adminFormRequest).mockResolvedValue({ data: gallery });

    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Galeri Video");
    await selectVideoUpload(user);
    await user.selectOptions(screen.getByLabelText("Kategori video beranda"), "ptsp");

    const video = new File(["video-bytes"], "clip.mp4", {
      type: "video/mp4",
    });
    await user.upload(screen.getByLabelText("Video"), video);

    await waitFor(() =>
      expect(captureVideoPoster).toHaveBeenCalledWith(video),
    );
    expect(await screen.findByAltText("Pratinjau poster")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const [path] = vi.mocked(adminFormRequest).mock.calls[0];
    expect(path).toBe("admin/gallery");
    const formData = formDataOf(vi.mocked(adminFormRequest));
    expect(formData.get("file")).toBe(video);
    expect(formData.get("video_category")).toBe("ptsp");
    expect(formData.get("thumbnail_file")).toBe(poster);
  });

  it("create mode: capture failure shows manual-poster recovery, blocks save until a manual poster is selected", async () => {
    vi.mocked(captureVideoPoster).mockRejectedValue(
      new Error("Video frame could not be decoded."),
    );
    vi.mocked(adminFormRequest).mockResolvedValue({ data: gallery });

    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Galeri Video");
    await selectVideoUpload(user);

    const video = new File(["video-bytes"], "clip.mp4", {
      type: "video/mp4",
    });
    await user.upload(screen.getByLabelText("Video"), video);

    await waitFor(() =>
      expect(captureVideoPoster).toHaveBeenCalledWith(video),
    );
    // Recovery UI: an explanatory message plus an image-only manual input.
    expect(
      await screen.findByText(/poster.*(gagal|manual)|manual.*poster/i),
    ).toBeInTheDocument();
    const posterInput = await screen.findByLabelText("Poster");
    expect(posterInput).toHaveAttribute(
      "accept",
      expect.stringContaining("image/jpeg"),
    );

    // Saving without any poster is blocked on the client.
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(/poster.*(wajib|harus|dibutuhkan)/i)).toBeInTheDocument();
    expect(adminFormRequest).not.toHaveBeenCalled();

    const manualPoster = new File(["manual-bytes"], "manual.jpg", {
      type: "image/jpeg",
    });
    await user.upload(posterInput, manualPoster);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const formData = formDataOf(vi.mocked(adminFormRequest));
    expect(formData.get("file")).toBe(video);
    expect(formData.get("thumbnail_file")).toBe(manualPoster);
  });

  it("edit mode: existing video without a poster saves a manual poster without re-uploading the video", async () => {
    const existingVideo: AdminGalleryItem = {
      ...gallery,
      media_type: "video_upload",
      file_path: "gallery/clip.mp4",
      thumbnail_path: null,
      mime_type: "video/mp4",
    };
    vi.mocked(adminShow).mockResolvedValue({ data: existingVideo });
    vi.mocked(adminFormRequest).mockResolvedValue({ data: existingVideo });

    const user = userEvent.setup();
    render(<GalleryEditor galleryId={existingVideo.id} />);

    await screen.findByLabelText("Judul");
    const posterInput = await screen.findByLabelText("Poster");

    const manualPoster = new File(["manual-bytes"], "manual-poster.jpg", {
      type: "image/jpeg",
    });
    await user.upload(posterInput, manualPoster);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const [path, options] = vi.mocked(adminFormRequest).mock.calls[0] as unknown as [
      string,
      { method?: string; formData?: FormData },
    ];
    expect(path).toBe(`admin/gallery/${existingVideo.id}`);
    expect(options.method).toBe("PUT");
    expect(options.formData?.get("thumbnail_file")).toBe(manualPoster);
    expect(options.formData?.get("file")).toBeNull();
    expect(captureVideoPoster).not.toHaveBeenCalled();
  });

  it("create mode: selecting a library video and manual poster submits media_file_id", async () => {
    vi.mocked(adminFormRequest).mockResolvedValue({ data: gallery });

    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Video dari Media Library");
    await selectVideoUpload(user);
    await user.click(screen.getByRole("button", { name: "Pilih dari Perpustakaan" }));
    await user.click(screen.getByRole("button", { name: "Select test library video" }));

    const poster = new File(["poster"], "poster.jpg", { type: "image/jpeg" });
    await user.upload(screen.getByLabelText("Poster"), poster);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const formData = formDataOf(vi.mocked(adminFormRequest));
    expect(formData.get("media_file_id")).toBe("73");
    expect(formData.get("thumbnail_file")).toBe(poster);
    expect(formData.get("file")).toBeNull();
  });

  it("create mode: ignores a late poster capture after switching to an image", async () => {
    let resolveCapture: ((file: File) => void) | undefined;
    vi.mocked(captureVideoPoster).mockImplementation(
      () => new Promise((resolve) => { resolveCapture = resolve; }),
    );
    vi.mocked(adminFormRequest).mockResolvedValue({ data: gallery });

    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Galeri Gambar");
    await selectVideoUpload(user);
    await user.upload(
      screen.getByLabelText("Video"),
      new File(["video"], "clip.mp4", { type: "video/mp4" }),
    );
    await waitFor(() => expect(captureVideoPoster).toHaveBeenCalledOnce());

    await user.click(screen.getByRole("combobox", { name: "Tipe Media" }));
    await user.click(await screen.findByRole("option", { name: "Gambar" }));
    expect(screen.queryByLabelText("Kategori video beranda")).toBeNull();
    const image = new File(["image"], "court.jpg", { type: "image/jpeg" });
    await user.upload(screen.getByLabelText("Gambar"), image);

    resolveCapture?.(new File(["poster"], "late-poster.jpg", { type: "image/jpeg" }));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledOnce());
    const formData = formDataOf(vi.mocked(adminFormRequest));
    expect(formData.get("file")).toBe(image);
    expect(formData.get("thumbnail_file")).toBeNull();
  });

  it("does not mint a preview URL for a poster capture that resolves after unmount", async () => {
    let resolveCapture: ((file: File) => void) | undefined;
    vi.mocked(captureVideoPoster).mockImplementation(
      () => new Promise((resolve) => { resolveCapture = resolve; }),
    );

    const user = userEvent.setup();
    const { unmount } = render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Galeri Video");
    await selectVideoUpload(user);
    await user.upload(
      screen.getByLabelText("Video"),
      new File(["video"], "clip.mp4", { type: "video/mp4" }),
    );
    await waitFor(() => expect(captureVideoPoster).toHaveBeenCalledOnce());

    unmount();
    await act(async () => {
      resolveCapture?.(new File(["poster"], "late-poster.jpg", { type: "image/jpeg" }));
    });

    expect(createObjectURLSpy).not.toHaveBeenCalled();
    expect(revokeObjectURLSpy).not.toHaveBeenCalled();
  });

  it("uploads a large video (> 4 MiB) via uploadFileChunked and submits media_file_id with poster", async () => {
    const poster = new File(["poster-bytes"], "video-poster.jpg", {
      type: "image/jpeg",
    });
    vi.mocked(captureVideoPoster).mockResolvedValue(poster);
    vi.mocked(uploadFileChunked).mockResolvedValue({
      id: 901,
      filename: "ptsp-100mb.mp4",
      original_name: "ptsp-100mb.mp4",
      mime_type: "video/mp4",
      size: CHUNK_UPLOAD_THRESHOLD_BYTES + 1024,
      disk: "public",
      path: "media/ptsp-100mb.mp4",
      url: "/storage/media/ptsp-100mb.mp4",
      is_favorite: false,
      uploaded_by: 1,
      created_at: "2026-12-18T00:00:00Z",
      updated_at: "2026-12-18T00:00:00Z",
    });
    vi.mocked(adminFormRequest).mockResolvedValue({ data: gallery });

    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Video PTSP Besar");
    await selectVideoUpload(user);

    const largeVideo = new File(["v"], "ptsp-100mb.mp4", { type: "video/mp4" });
    Object.defineProperty(largeVideo, "size", {
      value: CHUNK_UPLOAD_THRESHOLD_BYTES + 1024,
    });
    await user.upload(screen.getByLabelText("Video"), largeVideo);

    await waitFor(() => expect(captureVideoPoster).toHaveBeenCalledWith(largeVideo));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(uploadFileChunked).toHaveBeenCalledTimes(1));
    expect(uploadFileChunked).toHaveBeenCalledWith(
      largeVideo,
      expect.objectContaining({ context: "gallery" }),
    );
    await waitFor(() => expect(adminFormRequest).toHaveBeenCalledTimes(1));
    const formData = formDataOf(vi.mocked(adminFormRequest));
    expect(formData.get("media_file_id")).toBe("901");
    expect(formData.get("thumbnail_file")).toBe(poster);
    expect(formData.get("file")).toBeNull();
  });

  it("blocks saving a gallery file above 100 MiB on the client without API calls", async () => {
    const user = userEvent.setup();
    render(<GalleryEditor />);

    await user.type(screen.getByLabelText("Judul"), "Terlalu Besar");
    const oversizedImage = new File(["img"], "huge.png", { type: "image/png" });
    Object.defineProperty(oversizedImage, "size", {
      value: MAX_MEDIA_UPLOAD_BYTES + 1,
    });
    await user.upload(screen.getByLabelText("Gambar"), oversizedImage);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText(/melebihi batas maksimal 100 MB/i)).toBeInTheDocument();
    expect(uploadFileChunked).not.toHaveBeenCalled();
    expect(adminFormRequest).not.toHaveBeenCalled();
    expect(adminCreate).not.toHaveBeenCalled();
  });
});
