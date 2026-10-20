import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ isAdminIt: true }));

type UploadResult = Awaited<ReturnType<typeof adminUploadImage>>;

const createObjectURL = vi.fn((source: Blob) => `blob:${(source as File).name}`);
const revokeObjectURL = vi.fn();

function deferredUpload() {
  let resolve!: (value: UploadResult) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<UploadResult>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const uploadedTo = (url: string) => ({ data: { url } }) as unknown as UploadResult;

vi.mock("next/navigation", async () => {
  const { nextNavigationMock } = await import("@/test-utils/cms-page-mocks");
  return nextNavigationMock("/cms/dashboard/maklumat-pelayanan");
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ isAdminIt: auth.isAdminIt, isLoading: false }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const { cmsAdminClientMock } = await import("@/test-utils/cms-page-mocks");
  return cmsAdminClientMock();
});

import {
  adminRequest,
  adminUpdateSettings,
  adminUploadImage,
} from "@/lib/cms-admin-client";

import MaklumatPelayananSettingsPage from "./page";

const WIRE = {
  maklumat: [
    { key: "maklumat_publik_image", value: "/storage/maklumat-publik.png" },
    { key: "maklumat_informasi_image", value: "" },
  ],
  general: [{ key: "site_name", value: "PN Tanah Grogot" }],
};

const EXPECTED_PAYLOAD = {
  maklumat_publik_image: "/storage/maklumat-publik.png",
  maklumat_informasi_image: "",
};

describe("MaklumatPelayananSettingsPage", () => {
  beforeEach(() => {
    auth.isAdminIt = true;
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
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
    vi.mocked(adminRequest).mockReset();
    vi.mocked(adminUpdateSettings).mockReset();
    vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
    vi.mocked(adminUploadImage).mockReset();
  });
  afterEach(cleanup);

  it("loads settings and renders the preview from wire values with fallback", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    render(<MaklumatPelayananSettingsPage />);

    const firstPreview = await screen.findByAltText("Preview Maklumat Pelayanan");
    expect(firstPreview).toHaveAttribute("src", "/storage/maklumat-publik.png");

    // Empty wire value falls back to the bundled asset.
    const secondPreview = screen.getByAltText("Preview Maklumat Pelayanan Informasi");
    expect(secondPreview).toHaveAttribute("src", "/assets/quick-informasi-perkara.jpg");

    expect(screen.queryByText(/Preview tidak tersedia/)).not.toBeInTheDocument();
  });

  it("saves exactly the two maklumat image keys", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const user = userEvent.setup();

    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    await user.click(screen.getByRole("button", { name: "Simpan Perubahan" }));

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(EXPECTED_PAYLOAD),
    );
  });

  it("shows the load-failure message, not the save message, when loading fails", async () => {
    vi.mocked(adminRequest).mockRejectedValue(new Error("HTTP 500"));

    render(<MaklumatPelayananSettingsPage />);

    expect(
      await screen.findByText("Gagal memuat pengaturan Maklumat Pelayanan."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Gagal menyimpan pengaturan gambar Maklumat Pelayanan."),
    ).toBeNull();
  });

  it("does not request settings for a non-admin and shows the access message", async () => {
    auth.isAdminIt = false;

    render(<MaklumatPelayananSettingsPage />);

    expect(await screen.findByText(/tidak memiliki akses/i)).toBeInTheDocument();
    expect(adminRequest).not.toHaveBeenCalled();
  });

  it("does not let a stale load error mask a later upload message", async () => {
    vi.mocked(adminRequest).mockRejectedValueOnce(new Error("down"));
    vi.mocked(adminUploadImage).mockResolvedValue({
      data: { url: "/storage/baru.png" },
    } as unknown as Awaited<ReturnType<typeof adminUploadImage>>);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByText("Gagal memuat pengaturan Maklumat Pelayanan.");
    const [fileInput] = screen.getAllByLabelText("Upload gambar");
    await user.upload(fileInput, new File(["x"], "x.png", { type: "image/png" }));

    expect(await screen.findByText(/berhasil diunggah/i)).toBeInTheDocument();
  });

  it("shows a local preview while the upload is in flight, then the stored path", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const upload = deferredUpload();
    vi.mocked(adminUploadImage).mockReturnValue(upload.promise);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const [fileInput] = screen.getAllByLabelText("Upload gambar");
    await user.upload(fileInput, new File(["x"], "pilih.png", { type: "image/png" }));

    // The picked file is visible immediately, before the request resolves.
    const preview = screen.getByAltText("Preview Maklumat Pelayanan");
    await waitFor(() => expect(preview).toHaveAttribute("src", "blob:pilih.png"));
    // ...and the display-only blob URL never leaks into the settings field.
    expect(screen.getAllByLabelText("Path / URL gambar")[0]).toHaveValue(
      "/storage/maklumat-publik.png",
    );

    await act(async () => {
      upload.resolve(uploadedTo("/storage/pilih.png"));
    });

    await waitFor(() => expect(preview).toHaveAttribute("src", "/storage/pilih.png"));
    expect(screen.getAllByLabelText("Path / URL gambar")[0]).toHaveValue("/storage/pilih.png");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:pilih.png");
  });

  it("revokes the previous local preview when a newer file replaces it", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const first = deferredUpload();
    const second = deferredUpload();
    vi.mocked(adminUploadImage)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const [fileInput] = screen.getAllByLabelText("Upload gambar");
    await user.upload(fileInput, new File(["x"], "pertama.png", { type: "image/png" }));

    // The input is disabled while its request is in flight, so a second pick can
    // only arrive programmatically — the guards have to hold regardless.
    fireEvent.change(fileInput, {
      target: { files: [new File(["x"], "kedua.png", { type: "image/png" })] },
    });

    const preview = screen.getByAltText("Preview Maklumat Pelayanan");
    await waitFor(() => expect(preview).toHaveAttribute("src", "blob:kedua.png"));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:pertama.png");
  });

  it("ignores a stale upload that resolves after a newer selection", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const stale = deferredUpload();
    const fresh = deferredUpload();
    vi.mocked(adminUploadImage)
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(fresh.promise);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const [fileInput] = screen.getAllByLabelText("Upload gambar");
    await user.upload(fileInput, new File(["x"], "lama.png", { type: "image/png" }));
    fireEvent.change(fileInput, {
      target: { files: [new File(["x"], "baru.png", { type: "image/png" })] },
    });

    await act(async () => {
      fresh.resolve(uploadedTo("/storage/baru.png"));
    });
    await waitFor(() =>
      expect(screen.getAllByLabelText("Path / URL gambar")[0]).toHaveValue("/storage/baru.png"),
    );

    // The abandoned request must not overwrite the newer result.
    await act(async () => {
      stale.resolve(uploadedTo("/storage/lama.png"));
    });

    expect(screen.getAllByLabelText("Path / URL gambar")[0]).toHaveValue("/storage/baru.png");
    expect(screen.getByAltText("Preview Maklumat Pelayanan")).toHaveAttribute(
      "src",
      "/storage/baru.png",
    );
  });

  it("keeps the other card pending and Save locked until every upload settles", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const first = deferredUpload();
    const second = deferredUpload();
    vi.mocked(adminUploadImage)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const uploadInputs = screen.getAllByLabelText("Upload gambar");
    await user.upload(uploadInputs[0], new File(["x"], "satu.png", { type: "image/png" }));
    await user.upload(uploadInputs[1], new File(["x"], "dua.png", { type: "image/png" }));

    // Card A settles first. Card B is still in flight, so neither its input nor
    // Save may open up: saving now would persist a card whose upload is unfinished.
    await act(async () => {
      first.resolve(uploadedTo("/storage/satu.png"));
    });

    expect(screen.getAllByLabelText("Upload gambar")[0]).toBeEnabled();
    expect(screen.getAllByLabelText("Upload gambar")[1]).toBeDisabled();
    expect(screen.getByText("Mengunggah gambar...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simpan Perubahan" })).toBeDisabled();

    // The reverse order releases everything.
    await act(async () => {
      second.resolve(uploadedTo("/storage/dua.png"));
    });

    await waitFor(() => {
      expect(screen.getAllByLabelText("Upload gambar")[0]).toBeEnabled();
      expect(screen.getAllByLabelText("Upload gambar")[1]).toBeEnabled();
    });
    expect(screen.queryByText("Mengunggah gambar...")).toBeNull();
    expect(screen.getByRole("button", { name: "Simpan Perubahan" })).toBeEnabled();
  });

  it("keeps the two cards' uploads independent", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const first = deferredUpload();
    const second = deferredUpload();
    vi.mocked(adminUploadImage)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const uploadInputs = screen.getAllByLabelText("Upload gambar");
    await user.upload(uploadInputs[0], new File(["x"], "satu.png", { type: "image/png" }));
    // The other card stays usable while the first request is in flight.
    await user.upload(uploadInputs[1], new File(["x"], "dua.png", { type: "image/png" }));

    await act(async () => {
      second.resolve(uploadedTo("/storage/dua.png"));
      first.resolve(uploadedTo("/storage/satu.png"));
    });

    await waitFor(() => {
      const pathInputs = screen.getAllByLabelText("Path / URL gambar");
      expect(pathInputs[0]).toHaveValue("/storage/satu.png");
      expect(pathInputs[1]).toHaveValue("/storage/dua.png");
    });
  });

  it("reverts to the stored value and revokes the preview when the upload fails", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const upload = deferredUpload();
    vi.mocked(adminUploadImage).mockReturnValue(upload.promise);

    const user = userEvent.setup();
    render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const [fileInput] = screen.getAllByLabelText("Upload gambar");
    await user.upload(fileInput, new File(["x"], "gagal.png", { type: "image/png" }));

    await act(async () => {
      upload.reject(new Error("HTTP 500"));
    });

    expect(await screen.findByText(/Gagal mengunggah gambar/i)).toBeInTheDocument();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:gagal.png");
    expect(screen.getByAltText("Preview Maklumat Pelayanan")).toHaveAttribute(
      "src",
      "/storage/maklumat-publik.png",
    );
    expect(screen.getAllByLabelText("Path / URL gambar")[0]).toHaveValue("/storage/maklumat-publik.png");
  });

  it("revokes a live local preview on unmount", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const upload = deferredUpload();
    vi.mocked(adminUploadImage).mockReturnValue(upload.promise);

    const user = userEvent.setup();
    const { unmount } = render(<MaklumatPelayananSettingsPage />);

    await screen.findByAltText("Preview Maklumat Pelayanan");
    const [fileInput] = screen.getAllByLabelText("Upload gambar");
    await user.upload(fileInput, new File(["x"], "keluar.png", { type: "image/png" }));
    await waitFor(() => expect(revokeObjectURL).not.toHaveBeenCalled());

    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:keluar.png");
  });
});
