"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AccessibilityControls } from "@/components/accessibility-controls";
import { VisitorTracker } from "@/components/visitor-tracker";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { ChromeViewModel, MenuItem } from "@/lib/cms-types";

type PublicChromeProps = ChromeViewModel & {
  children: React.ReactNode;
};

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function isMenuItemActive(item: MenuItem, pathname: string, forceSticky: boolean): boolean {
  const matchesSelf =
    (forceSticky && item.href === "/") ||
    pathname === item.href ||
    (item.href !== "/" && pathname.startsWith(item.href));

  if (matchesSelf) {
    return true;
  }

  return (item.children ?? []).some((child) => isMenuItemActive(child, pathname, forceSticky));
}

function MenuAnchor({
  item,
  className,
  children,
}: {
  item: MenuItem;
  className: string;
  children: React.ReactNode;
}) {
  if (isExternalHref(item.href) || item.target === "_blank") {
    return (
      <a href={item.href} target={item.target ?? "_blank"} rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }

  return (
    <Link href={item.href} className={className}>
      {children}
    </Link>
  );
}

function HeaderMenuItem({
  item,
  pathname,
  forceSticky,
  depth = 0,
}: {
  item: MenuItem;
  pathname: string;
  forceSticky: boolean;
  depth?: number;
}) {
  const hasChildren = (item.children?.length ?? 0) > 0;
  const active = isMenuItemActive(item, pathname, forceSticky);

  return (
    <div className={depth === 0 ? "menu-item" : "submenu-item"}>
      <MenuAnchor
        item={item}
        className={
          depth === 0
            ? active
              ? "menu-link menu-link--active"
              : "menu-link"
            : active
              ? "submenu-link submenu-link--active"
              : "submenu-link"
        }
      >
        {item.label}
      </MenuAnchor>

      {hasChildren ? (
        <div className={depth === 0 ? "submenu-panel" : "submenu-panel submenu-panel--nested"}>
          <div className="submenu-panel__stack">
            {(item.children ?? []).map((child) => (
              <HeaderMenuItem
                key={`${item.href}-${child.href}-${child.label}`}
                item={child}
                pathname={pathname}
                forceSticky={forceSticky}
                depth={depth + 1}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PublicChrome({
  children,
  settings,
  headerMenu,
  footerMenu,
}: PublicChromeProps) {
  const pathname = usePathname();
  const forceSticky = pathname === "/preview/sticky-menu";
  const [isSticky, setIsSticky] = useState(forceSticky);

  useEffect(() => {
    const onScroll = () => {
      setIsSticky(forceSticky || window.scrollY > 96);
    };

    onScroll();
    window.addEventListener("scroll", onScroll);

    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, [forceSticky]);

  return (
    <div className="public-shell">
      <Suspense fallback={null}>
        <VisitorTracker />
      </Suspense>

      {settings.tagline.trim() ? (
        <div className="utility-strip">
          <div className="shell-inner utility-strip__inner">
            <p>{settings.tagline}</p>
            <div className="utility-strip__meta">
              <span>{settings.phone}</span>
              <span>{settings.email}</span>
              {Object.keys(settings.socialLinks).map((label) => (
                <span key={label}>{label}</span>
              ))}
              <AccessibilityControls defaults={settings.accessibilityDefaults} />
            </div>
          </div>
        </div>
      ) : null}

      <header className="branding-row">
        <div className="shell-inner branding-row__inner">
          <Link href="/" className="brand-mark">
            <Image
              src="/assets/pn-tanah-grogot-logo.png"
              alt="Logo resmi Pengadilan Negeri Tanah Grogot"
              width={655}
              height={80}
              priority
            />
          </Link>

          <div className="brand-actions">
            <Link href="/pencarian" className="button button--ghost">
              Cari
            </Link>
            <Link href="/hubungi-kami" className="button button--primary">
              Hubungi Kami
            </Link>
          </div>
        </div>
      </header>

      <div className={`main-nav ${isSticky ? "main-nav--sticky" : ""}`}>
        <div className="shell-inner main-nav__inner">
          <nav className="menu-row" aria-label="Menu utama">
            {headerMenu.map((item) => (
              <HeaderMenuItem
                key={`${item.href}-${item.label}`}
                item={item}
                pathname={pathname}
                forceSticky={forceSticky}
              />
            ))}
          </nav>

          <Link href="/preview/sticky-menu" className="sticky-pill">
            Sticky Menu
          </Link>
        </div>
      </div>

      <main>{children}</main>

      <footer className="site-footer">
        <div className="shell-inner footer-grid">
          <section className="footer-panel">
            <h2>Kontak, Alamat, dan Media Sosial</h2>
            <ul>
              <li>{settings.address}</li>
              <li>{settings.phone}</li>
              <li>{settings.email}</li>
              {Object.entries(settings.footerContactItems).map(([label, value]) => (
                <li key={label}>
                  {label}: {value}
                </li>
              ))}
              {Object.entries(settings.socialLinks).map(([label, href]) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noreferrer">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="footer-panel">
            <h2>Navigasi Footer & Statistik Pengunjung</h2>
            <ul>
              {footerMenu.map((item) => (
                <li key={`${item.href}-${item.label}`}>
                  <MenuAnchor item={item} className="footer-link">
                    {item.label}
                  </MenuAnchor>
                </li>
              ))}
              <li>Total pengunjung: {settings.visitorStats.total}</li>
              <li>Hari ini: {settings.visitorStats.today}</li>
              <li>Minggu ini: {settings.visitorStats.week}</li>
              <li>Bulan ini: {settings.visitorStats.month}</li>
            </ul>
          </section>

          {Object.keys(settings.footerLinks).length > 0 || Object.keys(settings.footerAphLinks).length > 0 ? (
            <section className="footer-panel">
              <h2>Tautan Tambahan & APH</h2>
              <ul>
                {Object.entries(settings.footerLinks).map(([label, href]) => (
                  <li key={label}>
                    <Link href={href}>{label}</Link>
                  </li>
                ))}
                {Object.entries(settings.footerAphLinks).map(([label, href]) => (
                  <li key={label}>
                    <a href={href} target="_blank" rel="noreferrer">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {settings.footerMapEmbed ? (
            <section className="footer-panel">
              <h2>Lokasi Pengadilan</h2>
              <div
                className="map-embed map-embed--footer"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.footerMapEmbed) }}
              />
            </section>
          ) : null}
        </div>
      </footer>

      <WhatsAppButton waNumber={settings.waNumber} />
    </div>
  );
}
