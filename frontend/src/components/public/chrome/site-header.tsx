"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { DesktopNav } from "./desktop-nav";
import { HeaderActions } from "./header-actions";
import { MobileNavButton, MobileNavDrawer, useMobileNav } from "./mobile-nav";

import type { MenuItem } from "@/lib/cms-types";

export function SiteHeader({ headerMenu }: { headerMenu: MenuItem[] }) {
  const pathname = usePathname();
  const forceSticky = pathname === "/preview/sticky-menu";
  const [isSticky, setIsSticky] = useState(forceSticky);
  const mobile = useMobileNav(pathname);

  useEffect(() => {
    const onScroll = () => {
      setIsSticky(forceSticky || window.scrollY > 60);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [forceSticky]);

  return (
    <header className={`site-header ${isSticky ? "site-header--stuck" : ""}`}>
      {/* ── Identity bar: logo + institution text (SK-127 split) ── */}
      <div className="site-header__identity">
        <div className="shell-inner site-header__identity-inner">
          <Link href="/" className="site-header__brand">
            <Image
              src="/assets/pn-tanah-grogot-logo.png"
              alt="Logo Pengadilan Negeri Tanah Grogot"
              width={50}
              height={70}
              priority
              className="site-header__logo"
            />
            <div className="site-header__text">
              <span className="site-header__org">
                MAHKAMAH AGUNG REPUBLIK INDONESIA
              </span>
              <span className="site-header__court">
                PENGADILAN NEGERI TANAH GROGOT KELAS II
              </span>
            </div>
          </Link>
        </div>
      </div>

      {/* ── Navigation bar: menu + CTA, separate from identity ── */}
      <div className="site-header__navbar">
        {/* DesktopNav owns the "Menu utama" nav landmark; this row is a
            plain layout div so landmarks are never nested. */}
        <div className="shell-inner site-header__inner">
          <div className="site-header__right">
            <DesktopNav headerMenu={headerMenu} pathname={pathname} />

            <HeaderActions />

            <MobileNavButton mobile={mobile} />
          </div>
        </div>
      </div>

      {/* Mobile drawer (sibling of the bars, inside header) */}
      <MobileNavDrawer
        mobile={mobile}
        headerMenu={headerMenu}
        pathname={pathname}
      />
    </header>
  );
}
