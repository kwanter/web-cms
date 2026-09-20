import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
let searchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/cms/dashboard/users",
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminList: vi.fn(),
    adminDelete: vi.fn(),
  };
});

import { adminList, adminDelete } from "@/lib/cms-admin-client";

import UsersPage from "./page";

import type { AdminUser } from "@/lib/cms-admin-types";

const staffUser: AdminUser = {
  id: 12,
  nip: "198501012010011001",
  name: "Siti Aminah",
  role: "staff_humas",
  is_active: true,
  last_login_at: null,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminUser[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 10, total: data.length },
});

describe("UsersPage", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    searchParams = new URLSearchParams("");
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
  });
  afterEach(cleanup);

  it("loads users from the admin client and renders them", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([staffUser]));

    render(<UsersPage />);

    await waitFor(() =>
      expect(adminList).toHaveBeenCalledWith(
        "admin/users",
        expect.objectContaining({ page: 1 }),
        expect.any(AbortSignal),
      ),
    );
    expect((await screen.findAllByText(staffUser.name)).length).toBeGreaterThan(0);
  });

  it("deletes a user through the right endpoint", async () => {
    vi.mocked(adminList).mockResolvedValue(paginated([staffUser]));
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<UsersPage />);

    const table = await screen.findByRole("table");
    const row = within(table).getByText(staffUser.name).closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const deleteButton = await screen.findByRole("menuitem", { name: /hapus/i });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(new RegExp(staffUser.name))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/users", staffUser.id),
    );

    // Page-level contract: confirming closes the dialog and refetches the
    // list (initial load + post-delete refetch = 2 adminList calls).
    await waitFor(() => expect(adminList).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
