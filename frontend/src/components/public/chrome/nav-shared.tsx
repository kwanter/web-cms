"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent, type ReactNode } from "react";

import type { MenuItem } from "@/lib/cms-types";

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

  if (isExternalHref(item.href) || item.target === "_blank") {
    return (
      <a
        href={item.href}
        target={item.target ?? "_blank"}
        rel="noreferrer"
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
}: {
  item: MenuItem;
  pathname: string;
  onClick?: () => void;
}) {
  const hasChildren = (item.children?.length ?? 0) > 0;
  const active = isMenuItemActive(item, pathname);
  // ponytail: navItemRef + handleKeyDown preserved verbatim from the original
  // public-chrome.tsx. The ref is never attached and the handler never wired
  // (pre-existing), so this is inert. Kept to guarantee a pure structural move
  // with zero behavior change. Attach ref + onKeyDown if arrow-key dropdown
  // navigation is needed.
  const navItemRef = useRef<HTMLDivElement>(null);

  // Handle arrow key navigation in dropdowns
  const handleKeyDown = (e: KeyboardEvent) => {
    if (!hasChildren) return;

    const navItem = navItemRef.current;
    if (!navItem) return;

    const dropdown = navItem.querySelector('.nav-dropdown') as HTMLElement;
    if (!dropdown) return;

    const dropdownLinks = Array.from(
      dropdown.querySelectorAll('.nav-link')
    ) as HTMLElement[];

    if (dropdownLinks.length === 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();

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
      const parentLink = navItem.querySelector('.nav-link') as HTMLElement;
      parentLink?.focus();
    }
  };

  void handleKeyDown;

  return (
    <div className="nav-item">
      <MenuAnchor
        item={item}
        className={active ? "nav-link nav-link--active" : "nav-link"}
        onClick={onClick}
      >
        {item.label}
      </MenuAnchor>

      {hasChildren ? (
        <div className="nav-dropdown">
          {(item.children ?? []).map((child) => (
            <NavBarItem
              key={`${item.href}-${child.href}-${child.label}`}
              item={child}
              pathname={pathname}
              onClick={onClick}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
