"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { HeaderActions } from "./header-actions";
import { NavBarItem } from "./nav-shared";

import type { MenuItem } from "@/lib/cms-types";

/**
 * Mobile menu logic + presentational pieces.
 *
 * The hamburger button lives inside `.site-header__right` while the drawer
 * (backdrop + panel) must render as a sibling AFTER `.site-header__inner`.
 * Because the two DOM nodes are not adjacent, state + effects live in the
 * `useMobileNav` hook and `SiteHeader` places `MobileNavButton` and
 * `MobileNavDrawer` at their original positions — preserving exact DOM.
 *
 * Modeled as a disclosure (aria-expanded + aria-controls), not a modal
 * dialog: screen readers keep landmark context while the drawer is open,
 * and Escape / backdrop-click close it.
 */
export function useMobileNav(pathname: string) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  const close = () => setMobileOpen(false);
  const toggle = () => setMobileOpen((o) => !o);

  // Close the drawer synchronously on route change.
  useLayoutEffect(() => {
    import("react-dom").then(({ flushSync }) => {
      flushSync(() => {
        setMobileOpen(false);
      });
    });
  }, [pathname]);

  // Escape key closes the drawer.
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [mobileOpen]);

  // Restore focus to the hamburger after a real close — never on mount.
  useEffect(() => {
    if (!mobileOpen) {
      if (wasOpen.current) hamburgerRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
  }, [mobileOpen]);

  // Disclosure keeps background in the tab/SR order ONLY while visually
  // open — inert hides main, footer, utility bar, and the accessibility
  // widget from both the moment it opens.
  useEffect(() => {
    const regions = Array.from(
      document.querySelectorAll<HTMLElement>(
        "main, .site-footer, .utility-bar, .accessibility-widget",
      ),
    );
    regions.forEach((el) => {
      el.inert = mobileOpen;
    });
    return () => {
      regions.forEach((el) => {
        el.inert = false;
      });
    };
  }, [mobileOpen]);

  return { mobileOpen, toggle, close, hamburgerRef, mobileMenuRef };
}

export function MobileNavButton({
  mobile,
}: {
  mobile: ReturnType<typeof useMobileNav>;
}) {
  const { mobileOpen, toggle, hamburgerRef } = mobile;
  return (
    <button
      ref={hamburgerRef}
      type="button"
      className="site-header__hamburger"
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
      aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
      aria-expanded={mobileOpen}
      aria-controls="mobile-menu"
    >
      {mobileOpen ? <X size={22} /> : <Menu size={22} />}
    </button>
  );
}

export function MobileNavDrawer({
  mobile,
  headerMenu,
  pathname,
}: {
  mobile: ReturnType<typeof useMobileNav>;
  headerMenu: MenuItem[];
  pathname: string;
}) {
  const { mobileOpen, close, mobileMenuRef } = mobile;
  if (!mobileOpen) return null;
  return (
    <>
      <div
        className="site-header__mobile-backdrop"
        onClick={close}
        aria-hidden="true"
      />
      <div ref={mobileMenuRef} className="site-header__mobile-menu" id="mobile-menu">
        <nav aria-label="Menu navigasi mobile">
          {headerMenu.map((item) => (
            <NavBarItem
              key={`mobile-${item.href}-${item.label}`}
              item={item}
              pathname={pathname}
              onClick={close}
            />
          ))}
        </nav>
        <HeaderActions />
      </div>
    </>
  );
}
