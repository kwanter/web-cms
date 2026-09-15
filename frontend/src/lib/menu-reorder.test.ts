import { describe, it, expect } from "vitest";

import { normalizeMenuTree, findMenuInTree, getSiblings } from "./menu-reorder";

import type { AdminMenu } from "@/lib/cms-admin-types";

// Simulates the real bug: API returns numeric id but string parent_id "2"
const rawApiTree: AdminMenu[] = [
  {
    id: 1,
    label: "Home",
    url: "/",
    target: null,
    icon: null,
    link_type: "route",
    linked_post_id: null,
    menu_location: "header",
    parent_id: null,
    sort_order: 0,
    is_active: true,
    children: [],
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
  },
  {
    id: 2,
    label: "Berita",
    url: "/berita",
    target: null,
    icon: null,
    link_type: "route",
    linked_post_id: null,
    menu_location: "header",
    parent_id: null,
    sort_order: 1,
    is_active: true,
    children: [
      // BUG: API serializes parent_id as string "2"
      {
        id: 3,
        label: "Berita Utama",
        url: "/berita/utama",
        target: null,
        icon: null,
        link_type: "route",
        linked_post_id: null,
        menu_location: "header",
        parent_id: "2" as unknown as number | null,
        sort_order: 0,
        is_active: true,
        children: [],
        created_at: "2026-01-01",
        updated_at: "2026-01-01",
      },
      {
        id: 4,
        label: "Berita Daerah",
        url: "/berita/daerah",
        target: null,
        icon: null,
        link_type: "route",
        linked_post_id: null,
        menu_location: "header",
        parent_id: "2" as unknown as number | null,
        sort_order: "1" as unknown as number,
        is_active: true,
        children: [],
        created_at: "2026-01-01",
        updated_at: "2026-01-01",
      },
    ],
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
  },
];

describe("normalizeMenuTree", () => {
  it("converts string parent_id to number", () => {
    const normalized = normalizeMenuTree(rawApiTree);
    const child = normalized[1].children[0];
    expect(child.parent_id).toBe(2);
    expect(typeof child.parent_id).toBe("number");
  });

  it("converts string sort_order to number", () => {
    const normalized = normalizeMenuTree(rawApiTree);
    const child = normalized[1].children[1];
    expect(child.sort_order).toBe(1);
    expect(typeof child.sort_order).toBe("number");
  });

  it("keeps numeric id as number", () => {
    const normalized = normalizeMenuTree(rawApiTree);
    expect(normalized[0].id).toBe(1);
    expect(typeof normalized[0].id).toBe("number");
  });

  it("preserves null parent_id", () => {
    const normalized = normalizeMenuTree(rawApiTree);
    expect(normalized[0].parent_id).toBeNull();
    expect(normalized[1].parent_id).toBeNull();
  });

  it("recursively normalizes nested children", () => {
    const nested: AdminMenu[] = [
      {
        id: 10,
        label: "Root",
        url: "/",
        target: null,
        icon: null,
        link_type: "route",
        linked_post_id: null,
        menu_location: "header",
        parent_id: null,
        sort_order: 0,
        is_active: true,
        children: [
          {
            id: 11,
            label: "Level 1",
            url: "/l1",
            target: null,
            icon: null,
            link_type: "route",
            linked_post_id: null,
            menu_location: "header",
            parent_id: "10" as unknown as number | null,
            sort_order: 0,
            is_active: true,
            children: [
              {
                id: 12,
                label: "Level 2",
                url: "/l1/l2",
                target: null,
                icon: null,
                link_type: "route",
                linked_post_id: null,
                menu_location: "header",
                parent_id: "11" as unknown as number | null,
                sort_order: 0,
                is_active: true,
                children: [],
                created_at: "2026-01-01",
                updated_at: "2026-01-01",
              },
            ],
            created_at: "2026-01-01",
            updated_at: "2026-01-01",
          },
        ],
        created_at: "2026-01-01",
        updated_at: "2026-01-01",
      },
    ];
    const normalized = normalizeMenuTree(nested);
    expect(normalized[0].children[0].parent_id).toBe(10);
    expect(normalized[0].children[0].children[0].parent_id).toBe(11);
  });
});

describe("findMenuInTree", () => {
  it("finds a menu by numeric id", () => {
    const found = findMenuInTree(rawApiTree, 3);
    expect(found).not.toBeNull();
    expect(found!.label).toBe("Berita Utama");
  });

  it("finds a top-level menu", () => {
    const found = findMenuInTree(rawApiTree, 1);
    expect(found).not.toBeNull();
    expect(found!.label).toBe("Home");
  });

  it("returns null for nonexistent id", () => {
    expect(findMenuInTree(rawApiTree, 999)).toBeNull();
  });
});

describe("getSiblings", () => {
  it("returns siblings for a child with string parent_id after normalization", () => {
    const normalized = normalizeMenuTree(rawApiTree);
    const child = normalized[1].children[0]; // Berita Utama, parent_id now 2
    const siblings = getSiblings(normalized, child);
    // Should find 2 siblings (Berita Utama + Berita Daerah)
    expect(siblings.length).toBe(2);
    expect(siblings.map((s) => s.id)).toEqual([3, 4]);
  });

  it("returns top-level siblings for a root menu", () => {
    const normalized = normalizeMenuTree(rawApiTree);
    const root = normalized[0]; // Home, parent_id null
    const siblings = getSiblings(normalized, root);
    expect(siblings.length).toBe(2);
    expect(siblings.map((s) => s.id)).toEqual([1, 2]);
  });

  it("returns empty array when parent does not exist in tree", () => {
    const orphan: AdminMenu = {
      id: 99,
      label: "Orphan",
      url: "/orphan",
      target: null,
      icon: null,
      link_type: "route",
      linked_post_id: null,
      menu_location: "header",
      parent_id: 50, // parent 50 not in tree
      sort_order: 0,
      is_active: true,
      children: [],
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    };
    // getSiblings only looks into the provided tree, so orphan's parent won't be found
    const siblings = getSiblings(rawApiTree, orphan);
    expect(siblings.length).toBe(0);
  });
});

/*
 * Regression contract: a raw API tree with string parent_id must still locate
 * the numeric parent and return its children. This test fails before the
 * numeric comparison fix because strict lookup on string parent_id returns [].
 */
describe("regression: string parent_id blocks reorder", () => {
  it("finds nested siblings when parent_id is serialized as a string", () => {
    const draggedMenu = rawApiTree[1].children[0]; // parent_id is raw string "2"
    // Without numeric coercion, findMenuInTree uses strict === and returns null
    // so getSiblings returns [], which aborts the reorder.
    expect(getSiblings(rawApiTree, draggedMenu).map((menu) => menu.id)).toEqual([3, 4]);
  });
});
