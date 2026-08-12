import { NavBarItem } from "./nav-shared";

import type { MenuItem } from "@/lib/cms-types";

export function DesktopNav({
  headerMenu,
  pathname,
}: {
  headerMenu: MenuItem[];
  pathname: string;
}) {
  return (
    <nav className="site-nav" aria-label="Menu utama">
      {headerMenu.map((item) => (
        <NavBarItem
          key={`${item.href}-${item.label}`}
          item={item}
          pathname={pathname}
        />
      ))}
    </nav>
  );
}
