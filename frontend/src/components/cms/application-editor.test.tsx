import { cleanup, render, screen, waitFor } from "@testing-library/react";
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
  };
});

import { adminCreate, adminShow, adminUpdate } from "@/lib/cms-admin-client";

import ApplicationEditor from "./application-editor";

import type { AdminApplication } from "@/lib/cms-admin-types";

const application: AdminApplication = {
  id: 11,
  name: "Layanan E-Court",
  slug: "layanan-e-court",
  description: "Pendaftaran perkara secara daring",
  url_link: "https://ecourt.example.test",
  icon_path: null,
  banner_path: null,
  category: "layanan",
  location: "homepage",
  is_active: true,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("ApplicationEditor", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
  });
  afterEach(cleanup);

  it("edit mode: loads the application and renders a loaded value in its input", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: application });

    render(<ApplicationEditor applicationId={application.id} />);

    await waitFor(() =>
      expect(adminShow).toHaveBeenCalledWith("admin/applications", application.id),
    );
    expect(await screen.findByLabelText("Nama Aplikasi")).toHaveValue(
      "Layanan E-Court",
    );
  });

  it("edit mode: submitting an unchanged form updates the record and redirects", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: application });
    vi.mocked(adminUpdate).mockResolvedValue({ data: application });

    const user = userEvent.setup();
    render(<ApplicationEditor applicationId={application.id} />);

    await screen.findByLabelText("Nama Aplikasi");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdate).toHaveBeenCalledWith(
        "admin/applications",
        application.id,
        {
          name: "Layanan E-Court",
          slug: "layanan-e-court",
          description: "Pendaftaran perkara secara daring",
          url_link: "https://ecourt.example.test",
          category: "layanan",
          location: "homepage",
          is_active: true,
        },
      ),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/applications");
  });

  it("create mode: submitting creates the record and redirects", async () => {
    vi.mocked(adminCreate).mockResolvedValue({ data: application });

    const user = userEvent.setup();
    render(<ApplicationEditor />);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminCreate).toHaveBeenCalledWith("admin/applications", {
        name: "",
        slug: "",
        description: "",
        url_link: "",
        category: "layanan",
        location: "homepage",
        is_active: true,
      }),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/applications");
  });
});
