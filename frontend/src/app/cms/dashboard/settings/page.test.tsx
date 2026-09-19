import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/cms/dashboard/settings",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: (role: string) => role === "admin_it" }),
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

import SettingsPage from "./page";

const WIRE = {
  general: [
    { group: "general", key: "site_name", value: "PN Tanah Grogot", is_public: true },
    {
      group: "general",
      key: "site_tagline",
      value: "Melayani dengan integritas",
      is_public: true,
    },
  ],
  contact: [
    {
      group: "contact",
      key: "contact_email",
      value: "info@pn-tanahgrogot.go.id",
      is_public: true,
    },
  ],
};

const LOADED_VALUES = {
  site_name: "PN Tanah Grogot",
  site_tagline: "Melayani dengan integritas",
  contact_email: "info@pn-tanahgrogot.go.id",
};

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.mocked(adminRequest).mockReset();
    vi.mocked(adminUpdateSettings).mockReset();
    vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
  });
  afterEach(cleanup);

  it("loads settings and renders a loaded value in its input", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    render(<SettingsPage />);

    expect(await screen.findByLabelText("Site Name")).toHaveValue("PN Tanah Grogot");
    expect(screen.getByLabelText("Site Tagline")).toHaveValue("Melayani dengan integritas");
  });

  it("saves the full loaded values map from Simpan Semua", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const user = userEvent.setup();

    render(<SettingsPage />);

    await screen.findByLabelText("Site Name");
    await user.click(screen.getByRole("button", { name: "Simpan Semua" }));

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(LOADED_VALUES),
    );
  });
});
