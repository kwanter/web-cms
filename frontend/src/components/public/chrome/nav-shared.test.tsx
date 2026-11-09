import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("renders a # top-level parent as a fly-down toggle without a Kunjungi link", () => {
    render(
      <NavBarItem
        item={item({
          label: "Layanan",
          href: "#",
          children: [item({ label: "Skema", href: "/layanan/skema" })],
        })}
        pathname="/"
      />,
    );

    const toggle = screen.getByRole("button", { name: /Layanan/ });
    expect(toggle.tagName).toBe("BUTTON");
    expect(screen.queryByText(/Kunjungi Layanan/)).toBeNull();
    expect(document.querySelector("a[href='/layanan/skema']")).not.toBeNull();
  });

  it("renders regular items as links", () => {
    render(<NavBarItem item={item({ label: "Berita", href: "/berita" })} pathname="/" />);

    expect(document.querySelector("a[href='/berita']")).not.toBeNull();
  });

  it("closes a clicked-open fly-down when the pointer moves elsewhere", async () => {
    const user = userEvent.setup();
    render(
      <NavBarItem
        item={item({
          label: "Tentang",
          href: "#",
          children: [item({ label: "Sejarah", href: "/tentang/sejarah" })],
        })}
        pathname="/"
      />,
    );

    const toggle = screen.getByRole("button", { name: /Tentang/ });
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    // Pointer is now somewhere else entirely (HOVER_CLOSE_DELAY = 180ms).
    fireEvent.mouseOver(document.body);
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("NavBarItem collapsible submenus", () => {
  it("keeps the Kunjungi row for parents with a real destination", () => {
    render(
      <NavBarItem
        item={item({
          label: "Profil",
          href: "/profil",
          children: [item({ label: "Sejarah", href: "/profil/sejarah" })],
        })}
        pathname="/"
      />,
    );

    expect(screen.getByText(/Kunjungi Profil/).tagName).toBe("A");
  });

  it("collapses a nested submenu until its toggle is clicked", async () => {
    const user = userEvent.setup();
    render(
      <NavBarItem
        item={item({
          label: "Profil",
          href: "#",
          children: [item({ label: "Sejarah", href: "/profil/sejarah" })],
        })}
        pathname="/"
        depth={2}
      />,
    );

    const toggle = screen.getByRole("button", { name: /Profil/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const childLink = document.querySelector("a[href='/profil/sejarah']");
    expect(childLink).not.toBeVisible();

    await user.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(childLink).toBeVisible();

    await user.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(childLink).not.toBeVisible();
  });

  it("collapses sub-submenus at any depth", async () => {
    const user = userEvent.setup();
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
          ],
        })}
        pathname="/"
      />,
    );

    // Expand the top-level fly-down; the nested group is still collapsed,
    // so the leaf is in the DOM but hidden.
    await user.click(screen.getByRole("button", { name: /Layanan/ }));

    const groupToggle = screen.getByRole("button", { name: /Profil/ });
    expect(groupToggle.getAttribute("aria-expanded")).toBe("false");
    const leaf = document.querySelector("a[href='/profil/sejarah']");
    expect(leaf).not.toBeNull();
    expect(leaf).not.toBeVisible();

    // Expand the nested group → leaf visible.
    await user.click(groupToggle);
    expect(groupToggle.getAttribute("aria-expanded")).toBe("true");
    expect(leaf).toBeVisible();
  });
});

describe("NavBarItem disclosure state is the only owner", () => {
  const parent = item({
    label: "Layanan",
    href: "#",
    children: [item({ label: "Skema", href: "/layanan/skema" })],
  });

  it("opens on hover only through state, so aria-expanded matches visibility", () => {
    vi.useFakeTimers();
    render(<NavBarItem item={parent} pathname="/" />);
    const toggle = screen.getByRole("button", { name: /Layanan/ });
    const navItem = toggle.closest(".nav-item")!;

    fireEvent.mouseEnter(navItem);
    // Inside the intent delay the panel is still closed in both places: the
    // old CSS :hover rule revealed it while aria-expanded said collapsed.
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(navItem.classList.contains("nav-item--open")).toBe(false);

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(navItem.classList.contains("nav-item--open")).toBe(true);
    vi.useRealTimers();
  });

  it("keeps the panel closed after Escape cancels a pending hover open", () => {
    vi.useFakeTimers();
    render(<NavBarItem item={parent} pathname="/" />);
    const toggle = screen.getByRole("button", { name: /Layanan/ });
    const navItem = toggle.closest(".nav-item")!;

    fireEvent.mouseEnter(navItem);
    act(() => {
      vi.advanceTimersByTime(50);
    });
    fireEvent.keyDown(navItem, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(navItem.classList.contains("nav-item--open")).toBe(false);
    vi.useRealTimers();
  });

  it("cancels a pending hover open when a click outside closes the panel", () => {
    vi.useFakeTimers();
    render(<NavBarItem item={parent} pathname="/" />);
    const toggle = screen.getByRole("button", { name: /Layanan/ });
    const navItem = toggle.closest(".nav-item")!;

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    fireEvent.mouseLeave(navItem);
    fireEvent.mouseEnter(navItem);
    act(() => {
      vi.advanceTimersByTime(50);
    });
    // An outside click closes it and must also drop the scheduled reopen.
    fireEvent.click(document.body);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    vi.useRealTimers();
  });
});
