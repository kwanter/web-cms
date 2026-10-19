import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import MenusPage from "./page";

import type { AdminMenu } from "@/lib/cms-admin-types";

const menu: AdminMenu = {
  id: 3,
  label: "Profil",
  url: "/profil",
  target: "_self",
  icon: null,
  link_type: "page",
  linked_post_id: null,
  menu_location: "header",
  parent_id: null,
  sort_order: 0,
  is_active: true,
  children: [],
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

describe("MenusPage", () => {
  beforeEach(() => {
    vi.mocked(adminList).mockReset();
    vi.mocked(adminDelete).mockReset();
    // The page also warms the halaman picker through admin/pages.
    vi.mocked(adminList).mockImplementation(async (resource: string) => {
      if (resource === "admin/menus") return { data: [menu] };
      return { data: [] };
    });
  });
  afterEach(cleanup);

  it("loads menus from the admin client and renders them", async () => {
    render(<MenusPage />);

    await waitFor(() => expect(adminList).toHaveBeenCalledWith("admin/menus"));
    expect((await screen.findAllByText(menu.label)).length).toBeGreaterThan(0);
  });

  it("keeps the menu grid and long URL shrinkable", async () => {
    const longUrl = `https://example.com/${"segment".repeat(40)}`;
    vi.mocked(adminList).mockImplementation(async (resource: string) => {
      if (resource === "admin/menus") return { data: [{ ...menu, url: longUrl }] };
      return { data: [] };
    });

    render(<MenusPage />);

    const heading = await screen.findByText("Struktur Menu");
    const card = heading.closest('[data-slot="card"]');
    const grid = card?.parentElement;
    const url = await screen.findByText(longUrl);
    const urlWrapper = url.parentElement;

    expect(grid, "menu grid not found").not.toBeNull();
    expect(card, "menu card not found").not.toBeNull();
    expect(grid).toHaveClass("lg:grid-cols-[minmax(0,1fr)_320px]");
    expect(card).toHaveClass("min-w-0");
    expect(url).toHaveClass("truncate");
    expect(urlWrapper).toHaveClass("flex-1", "min-w-0");
  });

  it("deletes a menu through the right endpoint", async () => {
    vi.mocked(adminDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<MenusPage />);

    await screen.findByText(menu.label);
    await user.click(screen.getByRole("button", { name: /^hapus$/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(new RegExp(menu.label))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Hapus" }));

    await waitFor(() =>
      expect(adminDelete).toHaveBeenCalledWith("admin/menus", menu.id),
    );
  });
});
