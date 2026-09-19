import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/cms/dashboard/maklumat-pelayanan",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ isAdminIt: true, isLoading: false }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminRequest: vi.fn(),
    adminUpdateSettings: vi.fn(),
  };
});

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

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
    vi.mocked(adminRequest).mockReset();
    vi.mocked(adminUpdateSettings).mockReset();
    vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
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
});
