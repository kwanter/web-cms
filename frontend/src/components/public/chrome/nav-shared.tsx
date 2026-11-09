"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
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
  // Top-level parents open a fly-down dropdown (hover intent + click);
  // deeper parents render as collapsible accordion groups, so every
  // nesting level can be collapsed.
  const flyDown = depth === 1 && hasChildren;
  const accordion = depth > 1 && hasChildren;
  const active = isMenuItemActive(item, pathname);
  const [open, setOpen] = useState(false);
  const navItemRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const closeTimerRef = useRef<number | undefined>(undefined);
  // The pending hover-intent open. Kept in a ref so an explicit close (Escape,
  // outside click, toggle) can cancel it — otherwise a scheduled open lands
  // after the close and reopens a panel the operator dismissed.
  const openTimerRef = useRef<number | undefined>(undefined);
  // True when the panel was opened with a pointer click — a later
  // mouse-leave must close it even though the toggle keeps focus.
  const pointerOpenedRef = useRef(false);

  const clearCloseTimer = () => {
    window.clearTimeout(closeTimerRef.current);
  };

  const clearOpenTimer = () => {
    window.clearTimeout(openTimerRef.current);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      // Keyboard users keep the panel while focus stays inside; a pointer
      // click-open always closes on hover-out (the reported bug).
      if (
        navItemRef.current?.contains(document.activeElement) &&
        !pointerOpenedRef.current
      ) {
        return;
      }
      setOpen(false);
    }, HOVER_CLOSE_DELAY);
  };

  // Hover intent opens through the same setState the click-toggle uses, so
  // aria-expanded stays truthful for every pointer type. Hover applies only
  // to the top-level fly-down; deeper accordions are click-to-toggle.
  useEffect(() => {
    if (!flyDown) return;
    const el = navItemRef.current;
    if (!el) return;

    const enter = () => {
      clearCloseTimer();
      clearOpenTimer();
      openTimerRef.current = window.setTimeout(() => setOpen(true), HOVER_OPEN_DELAY);
    };
    const leave = () => {
      clearOpenTimer();
      scheduleClose();
    };

    el.addEventListener("mouseenter", enter);
    el.addEventListener("mouseleave", leave);
    return () => {
      clearOpenTimer();
      window.clearTimeout(closeTimerRef.current);
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mouseleave", leave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyDown]);

  // While any panel is open, pointer movement anywhere outside this item
  // (another menu, a leaf, the page) closes it — after the same grace
  // delay, so crossing gaps inside the header doesn't flicker. Keyboard
  // navigation never fires mouseover, so focus flows stay safe.
  useEffect(() => {
    if (!open) return;

    const onOver = (e: MouseEvent) => {
      if (navItemRef.current?.contains(e.target as Node)) {
        clearCloseTimer();
        return;
      }
      scheduleClose();
    };

    document.addEventListener("mouseover", onOver);
    return () => {
      document.removeEventListener("mouseover", onOver);
      clearCloseTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Close when pointer or focus moves entirely outside the item.
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: Event) => {
      if (navItemRef.current && !navItemRef.current.contains(e.target as Node)) {
        clearOpenTimer();
        setOpen(false);
      }
    };
    document.addEventListener("click", handleOutside);
    document.addEventListener("focusin", handleOutside);
    return () => {
      document.removeEventListener("click", handleOutside);
      document.removeEventListener("focusin", handleOutside);
    };
  }, [open]);

  // Handle arrow key navigation in dropdowns
  const handleKeyDown = (e: KeyboardEvent) => {
    if (!flyDown) return;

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
      // Cancel a pending hover open so the panel cannot come back after the
      // operator dismissed it.
      clearOpenTimer();
      setOpen(false);
      const parentToggle = navItem.querySelector('.nav-toggle-full') as HTMLElement;
      parentToggle?.focus();
    }
  };

  // Close an accordion group with Escape.
  const handleAccordionKeyDown = (e: KeyboardEvent) => {
    if (accordion && e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const handleToggleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    // detail > 0 = real pointer click; keyboard-activated clicks report 0
    // and keep the keyboard close behavior intact.
    pointerOpenedRef.current = e.nativeEvent.detail > 0;
    if (open) clearOpenTimer();
    setOpen((prev) => !prev);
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
      onKeyDown={accordion ? handleAccordionKeyDown : handleKeyDown}
    >
      {flyDown ? (
        <>
          <button
            type="button"
            className={`nav-toggle-full${active ? " nav-toggle-full--active" : ""}`}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={handleToggleClick}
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
      ) : accordion ? (
        <div className={`nav-subgroup${open ? " nav-subgroup--open" : ""}`}>
          <button
            type="button"
            className={`nav-subgroup__toggle${active ? " nav-subgroup__toggle--active" : ""}`}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={handleToggleClick}
          >
            {item.label}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={open ? "nav-toggle__icon nav-toggle__icon--open" : "nav-toggle__icon"}
            />
          </button>
          <div className="nav-subgroup__items" id={panelId} hidden={!open}>
            {!childrenCoverHref && item.href !== "/" && item.href !== "#" ? (
              <Link
                href={item.href}
                className="nav-link nav-link--direct"
                onClick={() => {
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
