import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";

import { NAV_ITEMS } from "@/lib/cms-dashboard-nav";
import { mapSidebarSection } from "@/lib/cms-mappers/home-sections";

import { PersonnelProfilesWidget } from "./personnel-profiles-widget";

afterEach(cleanup);
const role = { id: 1, category: "role_model" as const, name: "Siti", position: "Panitera", period: "2026", photo_url: "/storage/siti.jpg", href: "/halaman/profil-role-model" };
const agent = { ...role, id: 2, category: "change_agent" as const, name: "Budi", href: "/halaman/profil-agen-perubahan" };

it("shows actual profiles and navigates several agents without replacing the role model", async () => {
  render(<PersonnelProfilesWidget profiles={[role, agent, { ...agent, id: 3, name: "Dewi" }]} />);
  expect(screen.getByRole("img", { name: "Siti" })).toHaveAttribute("src", expect.stringContaining("siti.jpg"));
  expect(screen.getByRole("link", { name: /Siti/ })).toHaveAttribute("href", role.href);
  expect(screen.getByText("Budi")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Agen perubahan berikutnya" }));
  expect(screen.getByText("Dewi")).toBeInTheDocument();
  expect(screen.queryByText("Budi")).not.toBeInTheDocument();
  expect(screen.getByText("Siti")).toBeInTheDocument();
});

it("supports previous navigation and wraps at both carousel ends", async () => {
  render(<PersonnelProfilesWidget profiles={[role, agent, { ...agent, id: 3, name: "Dewi" }]} />);

  await userEvent.click(screen.getByRole("button", { name: "Agen perubahan sebelumnya" }));
  expect(screen.getByText("Dewi")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Agen perubahan berikutnya" }));
  expect(screen.getByText("Budi")).toBeInTheDocument();
});

it("preserves legacy links only before active profiles exist, then hides empty data categories", () => {
  const { rerender, container } = render(<PersonnelProfilesWidget profiles={[]} />);
  expect(screen.getByRole("link", { name: /Profil Role Model/ })).toHaveAttribute(
    "href",
    "/halaman/profil-role-model",
  );
  expect(screen.getByRole("link", { name: /Profil Agen Perubahan/ })).toHaveAttribute(
    "href",
    "/halaman/profil-agen-perubahan",
  );

  rerender(<PersonnelProfilesWidget profiles={[agent]} />);
  expect(screen.queryByText("Role Model")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Profil Role Model/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByText("Budi")).toBeInTheDocument();
  expect(container).not.toBeEmptyDOMElement();
});

it("retains a section heading for the data-driven widget", () => {
  render(<PersonnelProfilesWidget profiles={[role]} />);

  expect(screen.getByRole("heading", { level: 2, name: "Role Model & Agen Perubahan" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Siti/ })).toHaveAttribute("href", role.href);
  expect(screen.queryByRole("heading", { level: 3, name: "Agen Perubahan" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("does not render an image element when a profile photo URL is empty", () => {
  render(<PersonnelProfilesWidget profiles={[{ ...role, photo_url: "" }]} />);

  expect(screen.queryByRole("img", { name: "Siti" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Siti/ })).toBeInTheDocument();
});

it("maps old payloads to an empty profile list and restricts CMS menu to admin IT", () => {
  expect(mapSidebarSection(null, undefined, { items: [], formUrl: "" }).personnelProfiles).toEqual([]);
  const entry = NAV_ITEMS.find(item => item.href === "/cms/dashboard/personnel-profiles");
  expect(entry?.roles).toEqual(["admin_it"]);
});
