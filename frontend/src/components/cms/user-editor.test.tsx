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
    adminShow: vi.fn(),
    adminUpdate: vi.fn(),
  };
});

import { adminCreate, adminShow, adminUpdate } from "@/lib/cms-admin-client";

import UserEditor from "./user-editor";

import type { AdminUser } from "@/lib/cms-admin-types";

const adminUser: AdminUser = {
  id: 31,
  nip: "198501012010011001",
  name: "Budi Santoso",
  role: "staff_humas",
  is_active: true,
  last_login_at: null,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("UserEditor", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(adminCreate).mockReset();
    vi.mocked(adminShow).mockReset();
    vi.mocked(adminUpdate).mockReset();
  });
  afterEach(cleanup);

  it("edit mode: loads the user and renders a loaded value in its input", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: adminUser });

    render(<UserEditor userId={adminUser.id} />);

    await waitFor(() =>
      expect(adminShow).toHaveBeenCalledWith("admin/users", adminUser.id),
    );
    expect(await screen.findByLabelText("NIP")).toHaveValue(
      "198501012010011001",
    );
  });

  it("edit mode: submitting an unchanged form strips the empty password and redirects", async () => {
    vi.mocked(adminShow).mockResolvedValue({ data: adminUser });
    vi.mocked(adminUpdate).mockResolvedValue({ data: adminUser });

    const actor = userEvent.setup();
    render(<UserEditor userId={adminUser.id} />);

    await screen.findByLabelText("NIP");
    await actor.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdate).toHaveBeenCalledWith("admin/users", adminUser.id, {
        nip: adminUser.nip,
        name: adminUser.name,
        role: adminUser.role,
        is_active: true,
      }),
    );
    expect(vi.mocked(adminUpdate).mock.calls[0][2]).not.toHaveProperty(
      "password",
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/users");
  });

  it("create mode: submitting keeps the typed password and redirects", async () => {
    vi.mocked(adminCreate).mockResolvedValue({ data: adminUser });

    const user = userEvent.setup();
    render(<UserEditor />);

    await user.type(screen.getByLabelText("Password"), "rahasia123");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminCreate).toHaveBeenCalledWith("admin/users", {
        nip: "",
        name: "",
        role: "staff_humas",
        password: "rahasia123",
        is_active: true,
      }),
    );
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/users");
  });
});
