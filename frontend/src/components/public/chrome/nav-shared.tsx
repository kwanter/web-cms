"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import type { MenuItem } from "@/lib/cms-types";

const HOVER_OPEN_DELAY = 100;
const HOVER_CLOSE_DELAY = 180;

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function isMenuItemActive(item: MenuItem, pathname: string): boolean {
  if (
    pathname === item.href ||
    (item.href !== "/" && pathname.startsWith(item.href))
  ) {
    return true;
  }
  return (item.children ?? []).some((child) =>
    isMenuItemActive(child, pathname),
  );
}

function MenuAnchor({
  item,
  className,
  children,
  onClick,
}: {
  item: MenuItem;
  className: string;
  children: ReactNode;
  onClick?: () => void;
}) {
  const handleClick = () => {
    onClick?.();
  };

  // "#" is the admin's self-link placeholder: a menu item that opens a
  // dropdown (or stands alone) but navigates nowhere.
  if (item.href === "#") {
    return (
      <span className={className} onClick={handleClick}>
        {children}
      </span>
    );
  }

  if (isExternalHref(item.href) || item.target === "_blank") {
    return (
      <a
        href={item.href}
        target={item.target ?? "_blank"}
        rel="noopener noreferrer"
        className={className}
        onClick={handleClick}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={item.href} className={className} onClick={handleClick}>
      {children}
    </Link>
  );
}

/** Maximum dropdown levels the header renders: top bar + one panel. */
export const NAV_MAX_DROPDOWN_DEPTH = 2;

export function NavBarItem({
  item,
  pathname,
  onClick,
  depth = 1,
}: {
  item: MenuItem;
  pathname: string;
  onClick?: () => void;
  depth?: number;
}) {
  const hasChildren = (item.children?.length ?? 0) > 0;
  // Depth cap: at the deepest rendered level an item with children is shown
  // as its own link and its subtree is flattened into the same panel, so an
  // over-nested menu in the admin can never produce a 3rd fly-out.
  const opensDropdown = hasChildren && depth < NAV_MAX_DROPDOWN_DEPTH;
  const active = isMenuItemActive(item, pathname);
  const [open, setOpen] = useState(false);
  const navItemRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Hover intent opens through the same setState the click-toggle uses, so
  // aria-expanded stays truthful for every pointer type. Close-on-leave is
  // cancelled while keyboard focus remains inside the item.
  useEffect(() => {
    if (!hasChildren) return;
    const el = navItemRef.current;
    if (!el) return;

    let openTimer: number | undefined;
    let closeTimer: number | undefined;

    const enter = () => {
      window.clearTimeout(closeTimer);
      openTimer = window.setTimeout(() => setOpen(true), HOVER_OPEN_DELAY);
    };
    const leave = () => {
      window.clearTimeout(openTimer);
      closeTimer = window.setTimeout(() => {
        if (el.contains(document.activeElement)) return;
        setOpen(false);
      }, HOVER_CLOSE_DELAY);
    };

    el.addEventListener("mouseenter", enter);
    el.addEventListener("mouseleave", leave);
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(closeTimer);
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mouseleave", leave);
    };
  }, [hasChildren]);

  // Close when pointer or focus moves entirely outside the item.
  useEffect(() => {
    if (!open || !hasChildren) return;
    const handleOutside = (e: Event) => {
      if (navItemRef.current && !navItemRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("click", handleOutside);
    document.addEventListener("focusin", handleOutside);
    return () => {
      document.removeEventListener("click", handleOutside);
      document.removeEventListener("focusin", handleOutside);
    };
  }, [open, hasChildren]);

  // Handle arrow key navigation in dropdowns
  const handleKeyDown = (e: KeyboardEvent) => {
    if (!hasChildren) return;

    const navItem = navItemRef.current;
    if (!navItem) return;

    const dropdown = navItem.querySelector('.nav-dropdown') as HTMLElement;
    if (!dropdown) return;

    const dropdownLinks = Array.from(
      dropdown.querySelectorAll('a[href]')
    ) as HTMLElement[];

    if (dropdownLinks.length === 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);

      const focused = document.activeElement as HTMLElement;
      const currentIndex = dropdownLinks.indexOf(focused);

      let nextIndex: number;

      if (e.key === 'ArrowDown') {
        nextIndex = currentIndex >= 0
          ? Math.min(currentIndex + 1, dropdownLinks.length - 1)
          : 0;
      } else {
        nextIndex = currentIndex >= 0
          ? Math.max(currentIndex - 1, 0)
          : dropdownLinks.length - 1;
      }

      dropdownLinks[nextIndex]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      const parentToggle = navItem.querySelector('.nav-toggle-full') as HTMLElement;
      parentToggle?.focus();
    }
  };

  // One tab stop per parent: the label itself is the disclosure control.
  // A parent whose own URL is not covered by a child keeps a visible
  // "Kunjungi" row inside the panel so top-level destinations survive.
  const childrenCoverHref =
    (item.children ?? []).some((child) => child.href === item.href);

  return (
    <div
      className={`nav-item${open ? " nav-item--open" : ""}`}
      ref={navItemRef}
      onKeyDown={handleKeyDown}
    >
      {opensDropdown ? (
        <>
          <button
            type="button"
            className={`nav-toggle-full${active ? " nav-toggle-full--active" : ""}`}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((prev) => !prev)}
          >
            {item.label}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={open ? "nav-toggle__icon nav-toggle__icon--open" : "nav-toggle__icon"}
            />
          </button>
          <div className="nav-dropdown" id={panelId}>
            {!childrenCoverHref && item.href !== "/" && item.href !== "#" ? (
              <Link
                href={item.href}
                className="nav-link nav-link--direct"
                onClick={() => {
                  setOpen(false);
                  onClick?.();
                }}
              >
                Kunjungi {item.label} →
              </Link>
            ) : null}
            {(item.children ?? []).map((child) => (
              <NavBarItem
                key={`${item.href}-${child.href}-${child.label}`}
                item={child}
                pathname={pathname}
                depth={depth + 1}
                onClick={() => {
                  setOpen(false);
                  onClick?.();
                }}
              />
            ))}
          </div>
        </>
      ) : hasChildren ? (
        // Depth cap reached: render as a grouped section — the item is the
        // group title (a link when it has a real destination, a plain header
        // for # self-links) and its subtree inlines as indented items.
        <div className="nav-subgroup">
          <MenuAnchor
            item={item}
            className={`nav-subgroup__title${active ? " nav-subgroup__title--active" : ""}`}
            onClick={onClick}
          >
            {item.label}
          </MenuAnchor>
          <div className="nav-subgroup__items">
            {(item.children ?? []).map((child) => (
              <NavBarItem
                key={`${item.href}-${child.href}-${child.label}`}
                item={child}
                pathname={pathname}
                depth={depth + 1}
                onClick={() => onClick?.()}
              />
            ))}
          </div>
        </div>
      ) : (
        <MenuAnchor
          item={item}
          className={active ? "nav-link nav-link--active" : "nav-link"}
          onClick={onClick}
        >
          {item.label}
        </MenuAnchor>
      )}
    </div>
  );
}
