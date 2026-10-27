import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mockSearch = vi.hoisted(() => ({ query: "" }));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(mockSearch.query), usePathname: () => "/cms/dashboard/personnel-profiles", useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/cms-admin-client", () => ({ adminList: vi.fn(), adminDelete: vi.fn() }));

import { adminDelete, adminList } from "@/lib/cms-admin-client";

import PersonnelProfilesPage from "./page";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mockSearch.query = "";
  vi.mocked(adminList).mockResolvedValue({ data: [{ id: 7, name: "Siti", category: "role_model", period: "2026", position: "Panitera", sort_order: 0, is_active: false, photo_url: "/photo.jpg" }], meta: { total: 1, current_page: 1, last_page: 1, per_page: 15 } });
  vi.mocked(adminDelete).mockResolvedValue(undefined);
});

it("offers create/edit and confirms before deleting an archived profile", async () => {
  const user = userEvent.setup();
  render(<PersonnelProfilesPage />);
  expect(await screen.findByRole("link", { name: "Tambah Profil" })).toHaveAttribute("href", "/cms/dashboard/personnel-profiles/new");
  const editLink = await screen.findByRole("link", { name: /Edit Siti/ });
  expect(editLink).toHaveAttribute("href", "/cms/dashboard/personnel-profiles/7/edit");
  const profileRow = editLink.closest("tr");
  expect(profileRow).not.toBeNull();
  expect(within(profileRow!).getByText("Arsip")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hapus Siti" }));
  expect(adminDelete).not.toHaveBeenCalled();
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Hapus" }));
  await waitFor(() => expect(adminDelete).toHaveBeenCalledWith("admin/personnel-profiles", 7));
});

it("shows a visible edit action beside delete for each profile", async () => {
  render(<PersonnelProfilesPage />);

  const row = (await screen.findByRole("button", { name: "Hapus Siti" })).closest("tr");
  expect(row).not.toBeNull();
  const edit = within(row!).getByRole("link", { name: "Edit profil Siti" });
  expect(edit).toHaveTextContent("Edit");
  expect(edit).toHaveAttribute("href", "/cms/dashboard/personnel-profiles/7/edit");
});

it("shows backend list errors with a retry action", async () => {
  vi.mocked(adminList).mockRejectedValue(new Error("Server unavailable"));
  render(<PersonnelProfilesPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Server unavailable");
  expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
});

it("shows an empty state when there are no matching profiles", async () => {
  vi.mocked(adminList).mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1, per_page: 15 } });
  render(<PersonnelProfilesPage />);

  expect(await screen.findByText("Tidak ada profil ditemukan.")).toBeInTheDocument();
});

it("passes URL search and category/status filters to the admin client", async () => {
  mockSearch.query = "search=Siti&category=change_agent&is_active=1";
  render(<PersonnelProfilesPage />);

  await waitFor(() => {
    expect(adminList).toHaveBeenCalledWith(
      "admin/personnel-profiles",
      expect.objectContaining({ search: "Siti", category: "change_agent", is_active: "1" }),
      expect.any(AbortSignal),
    );
  });
  expect(screen.getByLabelText("Filter kategori")).toHaveValue("change_agent");
  expect(screen.getByLabelText("Filter status")).toHaveValue("1");
});
