import { describe, expect, it } from "vitest";

import { buildPagePickerOptions, buildParentOptions, flattenMenuTree, pageHref } from "@/lib/menu-utils";

import type { AdminMenu, AdminPost } from "@/lib/cms-admin-types";

function menu(overrides: Partial<AdminMenu> & { id: number }): AdminMenu {
  return {
    id: overrides.id,
    label: overrides.label ?? `Menu ${overrides.id}`,
    url: overrides.url ?? "/",
    target: "_self",
    icon: null,
    link_type: "route",
    linked_post_id: null,
    menu_location: "header",
    parent_id: overrides.parent_id ?? null,
    sort_order: overrides.sort_order ?? 0,
    is_active: true,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    children: overrides.children ?? [],
  };
}

function page(overrides: Partial<AdminPost> & { id: number }): AdminPost {
  return {
    id: overrides.id,
    title: overrides.title ?? `Halaman ${overrides.id}`,
    slug: overrides.slug ?? `halaman-${overrides.id}`,
    status: overrides.status ?? "published",
  } as AdminPost;
}

describe("flattenMenuTree", () => {
  it("flattens nested menus with correct depth", () => {
    const tree = [
      menu({
        id: 1,
        children: [
          menu({ id: 2, children: [menu({ id: 3 })] }),
        ],
      }),
      menu({ id: 4 }),
    ];

    const flat = flattenMenuTree(tree);

    expect(flat.map(({ menu, depth }) => [menu.id, depth])).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
      [4, 0],
    ]);
  });

  it("returns empty array for empty input", () => {
    expect(flattenMenuTree([])).toEqual([]);
  });
});

describe("buildParentOptions", () => {
  it("indents child menus with em-dash prefix", () => {
    const tree = [
      menu({ id: 1, label: "Beranda", children: [menu({ id: 2, label: "Profil" })] }),
    ];

    const options = buildParentOptions(tree);

    expect(options).toEqual([
      { value: "1", label: "Beranda" },
      { value: "2", label: "— Profil" },
    ]);
  });
});

describe("pageHref", () => {
  it("builds the public halaman URL from a slug", () => {
    expect(pageHref("tentang-kami")).toBe("/halaman/tentang-kami");
  });
});

describe("buildPagePickerOptions", () => {
  it("lists every page, suffixing non-published status, sorted by title", () => {
    const options = buildPagePickerOptions([
      page({ id: 3, title: "Sejarah" }),
      page({ id: 1, title: "Alur Layanan", status: "draft" }),
      page({ id: 4, title: "Berita Bupati", status: "scheduled" }),
      page({ id: 2, title: "Profil" }),
    ]);

    expect(options).toEqual([
      { value: "1", label: "Alur Layanan (draft)" },
      { value: "4", label: "Berita Bupati (terjadwal)" },
      { value: "2", label: "Profil" },
      { value: "3", label: "Sejarah" },
    ]);
  });

  it("returns empty array for empty input", () => {
    expect(buildPagePickerOptions([])).toEqual([]);
  });
});
