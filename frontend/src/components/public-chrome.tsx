"use client";

import { Mail, MapPin, Menu, Phone, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useLayoutEffect, useState, useRef, Suspense, type ReactNode } from "react";

import { AccessibilityControls } from "@/components/accessibility-controls";
import VisitorTracker from "@/components/visitor-tracker";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { ChromeViewModel, MenuItem } from "@/lib/cms-types";

type PublicChromeProps = ChromeViewModel & {
  children: ReactNode;
};

function SocialIcon({ platform }: { platform: string }) {
  const p = platform.toLowerCase();
  if (p.includes("instagram")) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    );
  }
  if (p.includes("youtube") || p.includes("youtu.be")) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    );
  }
  if (p.includes("facebook")) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    );
  }
  if (p.includes("tiktok")) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.32 6.32 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" />
      </svg>
    );
  }
  // Default globe
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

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

function NavBarItem({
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
  const navItemRef = useRef<HTMLDivElement>(null);

  // Handle arrow key navigation in dropdowns
  const handleKeyDown = (e: React.KeyboardEvent) => {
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

export function PublicChrome({
  children,
  settings,
  headerMenu,
  footerMenu,
}: PublicChromeProps) {
  const pathname = usePathname();
  const forceSticky = pathname === "/preview/sticky-menu";
  const [isSticky, setIsSticky] = useState(forceSticky);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(orientation: landscape)').matches ? 'landscape' : 'portrait';
    }
    return 'portrait';
  });

  useEffect(() => {
    const onScroll = () => {
      setIsSticky(forceSticky || window.scrollY > 60);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [forceSticky]);

  useLayoutEffect(() => {
    import('react-dom').then(({ flushSync }) => {
      flushSync(() => { setMobileOpen(false); });
    });
  }, [pathname]);

  // Handle escape key to close mobile menu
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [mobileOpen]);

  // Focus trap for mobile menu
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileOpen) {
      // Return focus to hamburger when menu closes
      hamburgerRef.current?.focus();
      return;
    }

    // Focus trap when menu is open
    const focusableElements = mobileMenuRef.current?.querySelectorAll(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );

    if (!focusableElements || focusableElements.length === 0) return;

    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

    // Focus first element when menu opens
    firstElement?.focus();

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;

      if (e.shiftKey) {
        // Shift + Tab
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        // Tab
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleTab);

    return () => {
      document.removeEventListener('keydown', handleTab);
    };
  }, [mobileOpen]);

  // Handle orientation changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(orientation: landscape)');
    const handleOrientationChange = (e: MediaQueryListEvent) => {
      const newOrientation = e.matches ? 'landscape' : 'portrait';
      setOrientation(newOrientation);

      // Close mobile menu when rotating to landscape (better UX)
      if (newOrientation === 'landscape' && mobileOpen) {
        setMobileOpen(false);
      }
    };

    // Modern browsers
    mediaQuery.addEventListener('change', handleOrientationChange);

    return () => {
      mediaQuery.removeEventListener('change', handleOrientationChange);
    };
  }, [mobileOpen]);

  return (
    <div className="public-shell">
      {/* Skip link for keyboard users */}
      <a
        href="#main-content"
        className="skip-link"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            const mainContent = document.getElementById('main-content');
            mainContent?.focus();
          }
        }}
      >
        Langsung ke konten utama
      </a>
      <Suspense>
        <VisitorTracker />
      </Suspense>

      {/* ── Utility bar ────────────────────────────────────── */}
      <div className="utility-bar">
        <div className="shell-inner utility-bar__inner">
          {/* Contact info left */}
          {/* Contact info left */}
          <div className="utility-bar__left">
            {settings.tagline.trim() ? (
              <span className="utility-bar__slogan utility-bar__slogan--desktop">
                {settings.tagline}
              </span>
            ) : null}
            {settings.address ? (
              <span className="utility-bar__item utility-bar__address utility-bar__item--desktop">
                <MapPin size={13} strokeWidth={2} />
                {settings.address}
              </span>
            ) : null}
            {settings.phone ? (
              <a
                href={`tel:${settings.phone}`}
                className="utility-bar__item utility-bar__phone utility-bar__item--primary"
              >
                <Phone size={13} strokeWidth={2} />
                {settings.phone}
              </a>
            ) : null}
            {settings.email ? (
              <span className="utility-bar__item utility-bar__email utility-bar__item--desktop utility-bar__item--landscape">
                <Mail size={13} strokeWidth={2} />
                {settings.email}
              </span>
            ) : null}
          </div>

          {/* Social links right */}
          <div className="utility-bar__social">
            {Object.entries(settings.socialLinks).map(([label, href]) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="utility-bar__social-link"
                aria-label={label}
              >
                <SocialIcon platform={label} />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* ── Header: logo + text | menu + CTA ──────────────── */}
      <header className={`site-header ${isSticky ? "site-header--stuck" : ""}`}>
        <div className="shell-inner site-header__inner">
          {/* Left: logo + institution text */}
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

          {/* Right: menu + CTA */}
          <div className="site-header__right">
            <nav className="site-nav" aria-label="Menu utama">
              {headerMenu.map((item) => (
                <NavBarItem
                  key={`${item.href}-${item.label}`}
                  item={item}
                  pathname={pathname}
                />
              ))}
            </nav>

            <div className="site-header__actions">
              <Link
                href="/pencarian"
                className="site-header__btn site-header__btn--ghost"
              >
                <Search size={14} strokeWidth={2.5} />
                <span className="btn-label">Cari</span>
              </Link>
              <Link
                href="/hubungi-kami"
                className="site-header__btn site-header__btn--cta"
              >
                <Phone size={14} strokeWidth={2.5} />
                <span className="btn-label">Hubungi Kami</span>
              </Link>
            </div>

            {/* Mobile hamburger */}
            <button
              ref={hamburgerRef}
              type="button"
              className="site-header__hamburger"
              onClick={() => setMobileOpen((o) => !o)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setMobileOpen((o) => !o);
                }
              }}
              aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <>
            <div 
              className="site-header__mobile-backdrop"
              onClick={() => setMobileOpen(false)}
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
                    onClick={() => setMobileOpen(false)}
                  />
                ))}
              </nav>
            </div>
          </>
        )}
      </header>

      {/* ── Main content ─────────────────────────────────────── */}
      <main 
        id="main-content"
        className="animate-page-entrance"
        tabIndex={-1}
      >{children}</main>

      {/* ── Footer ──────────────────────────────────────────── */}
      <footer className="site-footer">
        <div className="shell-inner">
          {/* Mobile Accordion */}
          <div className="footer-accordion footer-mobile-only">
            <details>
              <summary>Navigasi</summary>
              <nav aria-label="Footer navigation">
                <ul className="footer-links">
                  {Object.entries(settings.footerAphLinks).map(
                    ([label, href]) => (
                      <li key={label}>
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="footer-link"
                        >
                          {label}
                        </a>
                      </li>
                    ),
                  )}
                </ul>
              </nav>
            </details>
            <details>
              <summary>Hubungi Kami</summary>
              <div className="footer-accordion-content">
                <address className="footer-address">
                  <p>
                    <MapPin size={14} aria-hidden="true" /> {settings.address}
                  </p>
                  <p>
                    <Phone size={14} aria-hidden="true" />{" "}
                    <a href={`tel:${settings.phone}`}>{settings.phone}</a>
                  </p>
                  <p>
                    <Mail size={14} aria-hidden="true" />{" "}
                    <a href={`mailto:${settings.email}`}>{settings.email}</a>
                  </p>
                </address>
                {Object.keys(settings.footerLinks).length > 0 && (
                  <ul className="footer-links" style={{ marginTop: "0.5rem" }}>
                    {Object.entries(settings.footerLinks).map(
                      ([label, href]) => (
                        <li key={label}>
                          <Link href={href} className="footer-link">
                            {label}
                          </Link>
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </div>
            </details>
            <details>
              <summary>Layanan</summary>
              <ul className="footer-links">
                {Object.entries(settings.footerLayananLinks).map(
                  ([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="footer-link"
                      >
                        {label}
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </details>
            <details>
              <summary>Jam & Statistik</summary>
              <div className="footer-accordion-content">
                <div className="footer-hours">
                  <p>
                    <strong>Jam Layanan:</strong>
                  </p>
                  <p>Senin - Kamis: {settings.serviceHoursMonThu}</p>
                  <p>Jumat: {settings.serviceHoursFri}</p>
                  <p>
                    <strong>Istirahat:</strong> {settings.breakHoursMonThu}
                  </p>
                </div>
                <div className="footer-stats">
                  <p>
                    Hari ini: <span>{settings.visitorStats.today}</span>
                  </p>
                  <p>
                    Minggu ini: <span>{settings.visitorStats.week}</span>
                  </p>
                  <p>
                    Tahun ini: <span>{settings.visitorStats.year}</span>
                  </p>
                  <p>
                    Total: <span>{settings.visitorStats.total}</span>
                  </p>
                </div>
              </div>
            </details>
          </div>

          {/* Tablet+ Grid */}
          <div className="footer-grid footer-desktop-only">
            <nav aria-label="Footer navigation">
              <h3>Navigasi</h3>
              <ul className="footer-links">
                {Object.entries(settings.footerAphLinks).map(
                  ([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="footer-link"
                      >
                        {label}
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </nav>

            <div>
              <h3>Hubungi Kami</h3>
              <address className="footer-address">
                <p>
                  <MapPin size={14} aria-hidden="true" /> {settings.address}
                </p>
                <p>
                  <Phone size={14} aria-hidden="true" />{" "}
                  <a href={`tel:${settings.phone}`}>{settings.phone}</a>
                </p>
                <p>
                  <Mail size={14} aria-hidden="true" />{" "}
                  <a href={`mailto:${settings.email}`}>{settings.email}</a>
                </p>
              </address>
              {Object.keys(settings.footerLinks).length > 0 && (
                <ul className="footer-links" style={{ marginTop: "0.5rem" }}>
                  {Object.entries(settings.footerLinks).map(
                    ([label, href]) => (
                      <li key={label}>
                        <Link href={href} className="footer-link">
                          {label}
                        </Link>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </div>

            <div>
              <h3>Layanan</h3>
              <ul className="footer-links">
                {Object.entries(settings.footerLayananLinks).map(
                  ([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="footer-link"
                      >
                        {label}
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </div>

            <div>
              <h3>Jam Layanan</h3>
              <div className="footer-hours">
                <p>Senin - Kamis: {settings.serviceHoursMonThu}</p>
                <p>
                  <strong>Istirahat:</strong> {settings.breakHoursMonThu}
                </p>
                <p>Jumat: {settings.serviceHoursFri}</p>
                <p>
                  <strong>Istirahat:</strong> {settings.breakHoursFri}
                </p>
              </div>
              <h3>Statistik</h3>
              <div className="footer-stats">
                <p>
                  Hari ini: <span>{settings.visitorStats.today}</span>
                </p>
                <p>
                  Minggu ini: <span>{settings.visitorStats.week}</span>
                </p>
                <p>
                  Tahun ini: <span>{settings.visitorStats.year}</span>
                </p>
                <p>
                  Total: <span>{settings.visitorStats.total}</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Copyright */}
        <div className="footer-copyright">
          © {new Date().getFullYear()} Pengadilan Negeri Tanah Grogot Kelas II
        </div>
      </footer>

      <AccessibilityControls
        defaults={settings.accessibilityDefaults}
        accessibility={settings.accessibility}
        textToSpeech={settings.textToSpeech}
      />
              </div>
          );
      }
