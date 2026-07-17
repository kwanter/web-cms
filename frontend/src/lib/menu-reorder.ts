import type { AdminMenu } from "@/lib/cms-admin-types";

/**
 * Recursively normalize numeric fields (id, parent_id, sort_order) on a menu tree.
 * The Laravel API may serialize these as strings in JSON responses.
 */
export function normalizeMenuTree(menus: AdminMenu[]): AdminMenu[] {
  return menus.map(function normalize(menu): AdminMenu {
    return {
      ...menu,
      id: Number(menu.id),
      parent_id: menu.parent_id == null ? null : Number(menu.parent_id),
      sort_order: Number(menu.sort_order),
      children: menu.children.map(normalize),
    };
  });
}

/**
 * Recursively find a menu by its id in a tree using strict equality.
 */
export function findMenuInTree(menus: AdminMenu[], id: number): AdminMenu | null {
  for (const menu of menus) {
    if (menu.id === id) return menu;
    const found = findMenuInTree(menu.children, id);
    if (found) return found;
  }
  return null;
}

/**
 * Get siblings (same parent + location) for a given menu within the tree.
 */
export function getSiblings(menus: AdminMenu[], menu: AdminMenu): AdminMenu[] {
  if (menu.parent_id == null) {
    return menus.filter((m) => m.menu_location === menu.menu_location);
  }
  // Uses numeric comparison: coerces parent_id to number so string "2" matches numeric 2
  const parent = findMenuInTree(menus, Number(menu.parent_id));
  return parent ? parent.children : [];
}
