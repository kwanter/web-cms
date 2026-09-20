import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ isAdminIt: true }));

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
});
