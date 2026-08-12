"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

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
 */
export function useMobileNav(pathname: string) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [orientation, setOrientation] = useState<"portrait" | "landscape">(
    () => {
      if (typeof window !== "undefined") {
        return window.matchMedia("(orientation: landscape)").matches
          ? "landscape"
          : "portrait";
      }
      return "portrait";
    },
  );
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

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

  // Focus trap + restore focus to the hamburger on close.
  useEffect(() => {
    if (!mobileOpen) {
      hamburgerRef.current?.focus();
      return;
    }

    const focusableElements = mobileMenuRef.current?.querySelectorAll(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );

    if (!focusableElements || focusableElements.length === 0) return;

    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

    firstElement?.focus();

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    document.addEventListener("keydown", handleTab);

    return () => {
      document.removeEventListener("keydown", handleTab);
    };
  }, [mobileOpen]);

  // Close on rotation to landscape; track orientation parity with origin.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(orientation: landscape)");
    const handleOrientationChange = (e: MediaQueryListEvent) => {
      const newOrientation = e.matches ? "landscape" : "portrait";
      setOrientation(newOrientation);

      if (newOrientation === "landscape" && mobileOpen) {
        setMobileOpen(false);
      }
    };

    mediaQuery.addEventListener("change", handleOrientationChange);

    return () => {
      mediaQuery.removeEventListener("change", handleOrientationChange);
    };
  }, [mobileOpen]);

  void orientation;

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
      <div
        ref={mobileMenuRef}
        className="site-header__mobile-menu"
        id="mobile-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu navigasi mobile"
        aria-hidden={!mobileOpen}
      >
        <nav aria-label="Menu mobile">
          {headerMenu.map((item) => (
            <NavBarItem
              key={`mobile-${item.href}-${item.label}`}
              item={item}
              pathname={pathname}
              onClick={close}
            />
          ))}
        </nav>
      </div>
    </>
  );
}
