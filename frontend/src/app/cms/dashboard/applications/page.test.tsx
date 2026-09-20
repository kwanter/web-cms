import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/applications",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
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
    adminList: vi.fn(),
    adminDelete: vi.fn(),
    adminDuplicate: vi.fn(),
    adminRestore: vi.fn(),
  };
});

import { adminList, adminDelete } from "@/lib/cms-admin-client";

import ApplicationsPage from "./page";

import type { AdminApplication } from "@/lib/cms-admin-types";

const application: AdminApplication = {
  id: 11,
  name: "Layanan E-Court",
  slug: "layanan-e-court",
  description: "Pendaftaran perkara secara daring",
  url_link: "https://ecourt.example.test",
  icon_path: null,
  banner_path: null,
  category: "Layanan Publik",
  location: "PN Tanah Grogot",
  is_active: true,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminApplication[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 10, total: data.length },
});

describe("ApplicationsPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
  });
  afterEach(cleanup);

  it("loads applications from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([application]));

    render(<ApplicationsPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/applications",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect(await screen.findByText(application.name)).toBeInTheDocument();
    expect(screen.getByText("Pendaftaran perkara secara daring")).toBeInTheDocument();
    expect(screen.getByText(application.category)).toBeInTheDocument();
    expect(screen.getByText(application.location)).toBeInTheDocument();
    expect(screen.getByText("Aktif")).toBeInTheDocument();
  });

  it("deletes an application through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([application]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<ApplicationsPage />);

    const table = await screen.findByRole("table");
    const row = within(table).getByText(application.name).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(new RegExp(application.name)),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/applications", application.id),
    );
  });
});
