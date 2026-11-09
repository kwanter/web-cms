import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MobileNavButton, MobileNavDrawer, useMobileNav } from "./mobile-nav";

import type { MenuItem } from "@/lib/cms-types";

const menu: MenuItem[] = [
  { label: "Berita", href: "/berita", target: "_self", children: [] },
];

/**
 * The drawer closes when CSS stops rendering the hamburger, so the test drives
 * the button's computed display and fires the resize a real viewport change
 * would.
 */
function crossToDesktop(container: HTMLElement) {
  // The real breakpoint lives in globals.css, which jsdom does not apply; an
  // inline display stands in for the media query hiding the button.
  const button = container.querySelector<HTMLElement>(".site-header__hamburger");
  if (!button) throw new Error("hamburger is missing");
  button.style.display = "none";
  act(() => {
    fireEvent(window, new Event("resize"));
  });
}

function Harness({ pathname }: { pathname: string }) {
  const mobile = useMobileNav(pathname);
  return (
    <div>
      <MobileNavButton mobile={mobile} />
      <main>Konten utama</main>
      <MobileNavDrawer mobile={mobile} headerMenu={menu} pathname={pathname} />
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("mobile drawer route ownership", () => {
  it("closes in the same commit as a route change", () => {
    const { rerender } = render(<Harness pathname="/berita" />);
    fireEvent.click(screen.getByRole("button", { name: "Buka menu" }));
    expect(screen.getByRole("button", { name: "Tutup menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    rerender(<Harness pathname="/pengumuman" />);

    // No effect, no dynamic import: the drawer is gone on the new route's first
    // paint.
    expect(screen.queryByRole("navigation", { name: "Menu navigasi mobile" })).toBeNull();
    expect(screen.getByRole("button", { name: "Buka menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("does not reopen the drawer when the reader navigates back", () => {
    const { rerender } = render(<Harness pathname="/berita" />);
    fireEvent.click(screen.getByRole("button", { name: "Buka menu" }));

    rerender(<Harness pathname="/pengumuman" />);
    rerender(<Harness pathname="/berita" />);

    expect(screen.getByRole("button", { name: "Buka menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("closes and un-inerts the page when the viewport crosses to desktop", () => {
    const { container } = render(<Harness pathname="/berita" />);
    const main = screen.getByText("Konten utama");
    fireEvent.click(screen.getByRole("button", { name: "Buka menu" }));
    expect(main.closest("main")?.inert).toBe(true);

    crossToDesktop(container);

    const button = container.querySelector(".site-header__hamburger");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(main.closest("main")?.inert).toBe(false);
  });
});
