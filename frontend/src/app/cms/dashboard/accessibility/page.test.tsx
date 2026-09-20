import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => {
  const { nextNavigationMock } = await import("@/test-utils/cms-page-mocks");
  return nextNavigationMock("/cms/dashboard/accessibility");
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: (role: string) => role === "admin_it" }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const { cmsAdminClientMock } = await import("@/test-utils/cms-page-mocks");
  return cmsAdminClientMock();
});

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import AccessibilitySettingsPage from "./page";

const WIRE = {
  accessibility: [
    { key: "accessibility_enabled", value: "false" },
    { key: "accessibility_default_font_scale", value: "1.25" },
    { key: "accessibility_default_contrast", value: "high" },
  ],
  general: [{ key: "site_name", value: "PN Tanah Grogot" }],
};

const EXPECTED_PAYLOAD = {
  accessibility_enabled: "false",
  accessibility_default_font_scale: "1.25",
  accessibility_default_contrast: "high",
  accessibility_default_motion: "system",
  accessibility_show_skip_links: "true",
  accessibility_show_reading_guide: "true",
  accessibility_show_focus_mode: "true",
  accessibility_show_dyslexia_font: "true",
};

describe("AccessibilitySettingsPage", () => {
  beforeEach(() => {
    vi.mocked(adminRequest).mockReset();
    vi.mocked(adminUpdateSettings).mockReset();
    vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
  });
  afterEach(cleanup);

  it("loads settings and renders loaded values in their controls", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    render(<AccessibilitySettingsPage />);

    await screen.findByLabelText("Ukuran teks default");
    await waitFor(() => {
      expect(screen.getByLabelText("Ukuran teks default")).toHaveValue(1.25);
      expect(screen.getByLabelText("Kontras default")).toHaveValue("high");
      expect(screen.getByLabelText("Aktifkan menu aksesibilitas")).not.toBeChecked();
    });
  });

  it("saves the fixed accessibility key set with defaults fallback", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const user = userEvent.setup();

    render(<AccessibilitySettingsPage />);

    await screen.findByLabelText("Ukuran teks default");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(EXPECTED_PAYLOAD),
    );
  });

  it("shows the load-failure message and disables saving when the load fails", async () => {
    vi.mocked(adminRequest).mockRejectedValue(new Error("HTTP 500"));

    render(<AccessibilitySettingsPage />);

    expect(
      await screen.findByText("Gagal memuat pengaturan aksesibilitas."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simpan" })).toBeDisabled();
  });
});
