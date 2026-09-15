import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NavBarItem } from "@/components/public/chrome/nav-shared";

import type { MenuItem } from "@/lib/cms-types";

function item(overrides: Partial<MenuItem> & { label: string }): MenuItem {
  return {
    href: `/${overrides.label.toLowerCase()}`,
    target: "_self",
    children: [],
    ...overrides,
  } as MenuItem;
}

afterEach(cleanup);

describe("NavBarItem self-link (#)", () => {
  it("renders a # leaf as a non-navigating span, not a link", () => {
    render(<NavBarItem item={item({ label: "Kosong", href: "#" })} pathname="/" />);

    const span = screen.getByText("Kosong");
    expect(span.tagName).toBe("SPAN");
    expect(document.querySelector("a[href='#']")).toBeNull();
  });

  it("renders a # parent as a dropdown button without a Kunjungi link", () => {
    render(
      <NavBarItem
        item={item({
          label: "Layanan",
          href: "#",
          children: [item({ label: "Skema", href: "/layanan/skema" })],
        })}
        pathname="/"
      />
    );

    // The parent toggle is a button, not a link.
    const toggle = screen.getByRole("button", { name: /Layanan/ });
    expect(toggle.tagName).toBe("BUTTON");

    // The "Kunjungi Layanan →" direct link must not exist for a # parent.
    expect(screen.queryByText(/Kunjungi Layanan/)).toBeNull();

    // The child still renders as a normal link.
    expect(document.querySelector("a[href='/layanan/skema']")).not.toBeNull();
  });

  it("keeps the Kunjungi row for non-# parents with a real destination", () => {
    render(
      <NavBarItem
        item={item({
          label: "Profil",
          href: "/profil",
          children: [item({ label: "Sejarah", href: "/profil/sejarah" })],
        })}
        pathname="/"
      />);

    expect(screen.getByText(/Kunjungi Profil/).tagName).toBe("A");
  });

  it("renders regular items as links", () => {
    render(<NavBarItem item={item({ label: "Berita", href: "/berita" })} pathname="/" />);

    expect(document.querySelector("a[href='/berita']")).not.toBeNull();
  });

  it("flattens level-3 subtrees into the level-2 panel", () => {
    render(
      <NavBarItem
        item={item({
          label: "Layanan",
          href: "#",
          children: [
            item({
              label: "Profil",
              href: "#",
              children: [item({ label: "Sejarah", href: "/profil/sejarah" })],
            }),
            item({ label: "Skema", href: "/layanan/skema" }),
          ],
        })}
        pathname="/"
      />,
    );

    // Level 2: "Profil" cannot open another dropdown — it renders as a
    // grouped section: a group title span plus its child inlined beneath it.
    expect(screen.queryByRole("button", { name: /Profil/ })).toBeNull();
    const title = screen.getByText("Profil");
    expect(title.tagName).toBe("SPAN");
    expect(title.className).toContain("nav-subgroup__title");
    expect(document.querySelector(".nav-subgroup__items")).not.toBeNull();

    // Level 3: flattened into the same panel as a plain link.
    expect(document.querySelector("a[href='/profil/sejarah']")).not.toBeNull();
    expect(document.querySelector("a[href='/layanan/skema']")).not.toBeNull();
  });
});
