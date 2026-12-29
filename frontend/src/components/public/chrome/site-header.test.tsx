import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SiteHeader } from "@/components/public/chrome/site-header";

import type { MenuItem } from "@/lib/cms-types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/berita",
}));

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

const headerMenu: MenuItem[] = [
  { label: "Berita", href: "/berita" },
  { label: "Pengumuman", href: "/pengumuman" },
];

function renderHeader() {
  return render(<SiteHeader headerMenu={headerMenu} />);
}

afterEach(cleanup);

describe("single-row site header", () => {
  it("renders the court identity inside the shared header row with the real logo link", () => {
    const { container } = renderHeader();

    const identity = container.querySelector(".site-header__inner");
    expect(identity, "identity and navigation must share a row").not.toBeNull();

    const brand = identity?.querySelector("a.site-header__brand");
    expect(brand).toHaveAttribute("href", "/");
    expect(screen.getByText("PENGADILAN NEGERI TANAH GROGOT KELAS II")).toBeInTheDocument();
    const logo = screen.getByAltText("Logo Pengadilan Negeri Tanah Grogot");
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute("src", "/assets/pn-tanah-grogot-logo-144.png");
  });

  it("places the brand and primary navigation in the same row without separate tiers", () => {
    const { container } = renderHeader();

    const row = container.querySelector(".site-header__inner");
    expect(row?.querySelector(".site-header__brand")).not.toBeNull();
    expect(row?.querySelector('nav[aria-label="Menu utama"]')).not.toBeNull();
    expect(container.querySelector(".site-header__identity")).toBeNull();
    expect(container.querySelector(".site-header__navbar")).toBeNull();

    expect(screen.getByRole("link", { name: "Berita" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pengumuman" })).toBeInTheDocument();
  });

  it("keeps the mobile menu disclosure available in the navigation bar", () => {
    renderHeader();

    const toggle = screen.getByRole("button", { name: "Buka menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "mobile-menu");
  });

  it("names the header actions when their mobile text labels are hidden", () => {
    const { container } = renderHeader();
    for (const label of container.querySelectorAll<HTMLElement>(".btn-label")) {
      label.style.display = "none";
    }

    expect(container.querySelector('a[href="/pencarian"]')).toHaveAccessibleName("Cari");
    expect(container.querySelector('a[href="/hubungi-kami"]')).toHaveAccessibleName("Hubungi Kami");
  });

  it("keeps a single navigation landmark level (no nested nav elements)", () => {
    const { container } = renderHeader();

    const navs = container.querySelectorAll("nav");
    expect(navs.length).toBeGreaterThan(0);
    for (const nav of navs) {
      expect(
        nav.querySelectorAll("nav").length,
        "a nav landmark must never contain another nav landmark",
      ).toBe(0);
    }
  });
});
