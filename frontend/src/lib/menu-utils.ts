import type { AdminMenu, AdminMenuFormData, AdminPost } from "@/lib/cms-admin-types";

export type LocationFilter = "all" | "header" | "footer";

export interface MenuWithDepth {
  menu: AdminMenu;
  depth: number;
}

export const EMPTY_MENU_FORM: AdminMenuFormData = {
  label: "",
  url: "",
  target: "_self",
  icon: null,
  link_type: null,
  linked_post_id: null,
  menu_location: "header",
  parent_id: null,
  sort_order: 0,
  is_active: true,
};

export function flattenMenuTree(
  menus: AdminMenu[],
  depth = 0,
  result: MenuWithDepth[] = [],
): MenuWithDepth[] {
  for (const menu of menus) {
    result.push({ menu, depth });
    if (menu.children.length > 0) {
      flattenMenuTree(menu.children, depth + 1, result);
    }
  }
  return result;
}

export function buildParentOptions(
  menus: AdminMenu[],
  prefix = "",
): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  for (const menu of menus) {
    options.push({ value: String(menu.id), label: `${prefix}${menu.label}` });
    if (menu.children.length > 0) {
      options.push(...buildParentOptions(menu.children, `${prefix}— `));
    }
  }
  return options;
}

/** Public URL of a halaman, matching the (public)/halaman/[slug] route. */
export function pageHref(slug: string): string {
  return `/halaman/${slug}`;
}

/**
 * Dropdown options for the menu page picker: every existing page (drafts and
 * scheduled get a status suffix so the admin can tell them apart), title order.
 */
export function buildPagePickerOptions(
  pages: Pick<AdminPost, "id" | "title" | "status">[],
): { value: string; label: string }[] {
  return pages
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((page) => ({
      value: String(page.id),
      label:
        page.status === "published"
          ? page.title
          : page.status === "scheduled"
            ? `${page.title} (terjadwal)`
            : `${page.title} (draft)`,
    }));
}
