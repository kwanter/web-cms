"use client";

import { CalendarDays, Clock, Coffee, ExternalLink, Link as LinkIcon, Users } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { SocialIcon } from "@/components/public/chrome/social-icon";
import { SurfaceCard } from "@/components/public/shared";

import type {
  DetailSupporting,
  PublicSupporting,
  PublicVisitorStats,
  SidebarLinkItem,
} from "@/lib/public-supporting";

/**
 * Shared public supporting widgets (SK-127 sidebar parity). Rendered by the
 * home sidebar and the berita/pengumuman detail sidebar so the supporting
 * information is identical on both, reflowing below the article on phones.
 *
 * The pure extraction helpers and view types live in the neutral module
 * `lib/public-supporting.ts` (no "use client") so server pages can call
 * them during render; this file is widgets only. Only the types are
 * re-exported here — never the helper functions.
 */

export type { DetailSupporting, PublicSupporting, PublicVisitorStats, SidebarLinkItem };

/** Preview routes keep the lean sidebar: the extras are omitted there, while
 * the service hours card keeps its existing always-on behavior. */
export function useSupportingExtrasVisible(): boolean {
  const pathname = usePathname() ?? "/";
  return !pathname.startsWith("/preview");
}

/** ── Service hours ────────────────────────────────────────────────────
 * Extracted verbatim from the home sidebar so home and detail share one
 * widget. Fallback strings match the original inline block exactly. */
export function ServiceHoursWidget({ settings }: { settings?: Record<string, unknown> }) {
  const courtValue = (key: string) => {
    const value = settings?.[key];
    return typeof value === "string" && value.trim() ? value.trim() : "Belum dikonfigurasi";
  };
  return (
    <SurfaceCard title="Jam Layanan">
      <h3 className="service-hours__heading">Jam Kerja Pengadilan</h3>
      <div className="jam-layanan service-hours__court">
        {[
          { suffix: "mon_thu", label: "Senin — Kamis" },
          { suffix: "fri", label: "Jumat" },
        ].map(({ suffix, label }) => (
          <div className="jam-layanan__row" key={suffix}>
            <span className="jam-layanan__day-label"><CalendarDays size={18} aria-hidden="true" />{label}</span>
            <div className="jam-layanan__hours-row"><Clock size={18} aria-hidden="true" /><span className="sr-only">Jam kerja: </span><span>{courtValue(`court_work_hours_${suffix}`)}</span></div>
            <div className="jam-layanan__break-row"><Coffee size={18} aria-hidden="true" /><span>Istirahat: <span>{courtValue(`court_break_hours_${suffix}`)}</span></span></div>
          </div>
        ))}
      </div>
      <h3 className="service-hours__heading">Jam Layanan PTSP</h3>
      <div className="jam-layanan">
        <div className="jam-layanan__row">
          <span className="jam-layanan__day-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            Senin — Kamis
          </span>
          <div className="jam-layanan__hours-row">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>{String(settings?.["service_hours_mon_thu"] ?? "08.00 — 16.00 WITA")}</span>
          </div>
          <div className="jam-layanan__break-row">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
              <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
              <line x1="6" y1="1" x2="6" y2="4" />
              <line x1="10" y1="1" x2="10" y2="4" />
              <line x1="14" y1="1" x2="14" y2="4" />
            </svg>
            <span>Istirahat {String(settings?.["break_hours_mon_thu"] ?? "12.00 — 13.00")}</span>
          </div>
        </div>
        <hr className="jam-layanan__divider" />
        <div className="jam-layanan__row">
          <span className="jam-layanan__day-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            Jumat
          </span>
          <div className="jam-layanan__hours-row">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>{String(settings?.["service_hours_fri"] ?? "08.00 — 16.00 WITA")}</span>
          </div>
          <div className="jam-layanan__break-row">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
              <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
              <line x1="6" y1="1" x2="6" y2="4" />
              <line x1="10" y1="1" x2="10" y2="4" />
              <line x1="14" y1="1" x2="14" y2="4" />
            </svg>
            <span>Istirahat {String(settings?.["break_hours_fri"] ?? "11.30 — 13.00")}</span>
          </div>
        </div>
      </div>
    </SurfaceCard>
  );
}

/** ── Search ─────────────────────────────────────────────────────────── */
export function SidebarSearchForm() {
  if (!useSupportingExtrasVisible()) return null;

  return (
    <SurfaceCard title="Pencarian">
      <form role="search" action="/pencarian" method="get" className="supporting-search">
        <label className="sr-only" htmlFor="sidebar-search-q">
          Kata kunci pencarian
        </label>
        <input
          id="sidebar-search-q"
          type="search"
          name="q"
          placeholder="Cari berita, pengumuman, halaman…"
        />
        <button type="submit">Cari</button>
      </form>
    </SurfaceCard>
  );
}

/** ── Configured official links ──────────────────────────────────────── */
function OfficialLinkIcon({ href }: { href: string }) {
  const [failed, setFailed] = useState(false);
  let src = "/assets/pn-tanah-grogot-logo.png";
  try {
    if (!href.startsWith("/") || href.startsWith("//")) {
      const url = new URL(href);
      src = url.protocol === "https:" && !url.username && !url.password ? `${url.origin}/favicon.ico` : "";
    }
  } catch {
    src = "";
  }
  return (
    <span className="supporting-offlinks__icon" aria-hidden="true">
      {src && !failed ? (
        <Image src={src} alt="" width={28} height={28} unoptimized referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : <LinkIcon size={22} />}
    </span>
  );
}

export function OfficialLinksWidget({ links }: { links?: SidebarLinkItem[] }) {
  const visible = useSupportingExtrasVisible();
  if (!visible || !links || links.length === 0) return null;

  return (
    <SurfaceCard title="Tautan Resmi">
      <ul className="supporting-offlinks">
        {links.map((link, index) => (
          <li key={`${link.label}-${link.href}-${index}`}>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              <OfficialLinkIcon key={link.href} href={link.href} />
              <span className="supporting-offlinks__label">{link.label}</span>
              <ExternalLink className="supporting-offlinks__external" size={14} aria-hidden="true" />
              <span className="sr-only">(terbuka di tab baru)</span>
            </a>
          </li>
        ))}
      </ul>
    </SurfaceCard>
  );
}

/** ── Configured social links ────────────────────────────────────────── */
export function SocialLinksWidget({ links }: { links?: SidebarLinkItem[] }) {
  const visible = useSupportingExtrasVisible();
  if (!visible || !links || links.length === 0) return null;

  return (
    <div className="supporting-social">
      {links.map((link, index) => (
        <a
          key={`${link.label}-${link.href}-${index}`}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.label}
        >
          <SocialIcon platform={`${link.label} ${link.href}`} />
          <span>{link.label}</span>
          <span className="sr-only">(terbuka di tab baru)</span>
        </a>
      ))}
    </div>
  );
}

/** ── Visitor statistics ─────────────────────────────────────────────── */
const VISITOR_ROWS: Array<{ key: keyof PublicVisitorStats; label: string }> = [
  { key: "total", label: "Total" },
  { key: "today", label: "Hari ini" },
  { key: "week", label: "Minggu ini" },
  { key: "month", label: "Bulan ini" },
  { key: "year", label: "Tahun ini" },
];

export function VisitorStatsWidget({ stats }: { stats?: PublicVisitorStats | null }) {
  const visible = useSupportingExtrasVisible();
  // Not provided at all → the widget stays out of the sidebar entirely.
  if (!visible || stats === undefined) return null;

  return (
    <SurfaceCard title="Statistik Pengunjung">
      {stats === null ? (
        <p className="home-section-empty">Statistik pengunjung belum tersedia.</p>
      ) : (
        <dl className="supporting-stats supporting-stats--summary">
          {VISITOR_ROWS.map(({ key, label }) => (
            <div key={key} className={key === "total" ? "supporting-stats__total" : "supporting-stats__period"}>
              <dt>{key === "total" ? <Users size={19} aria-hidden="true" /> : <CalendarDays size={16} aria-hidden="true" />}{label}</dt>
              <dd>{stats[key] === null ? "–" : new Intl.NumberFormat("id-ID").format(stats[key])}</dd>
            </div>
          ))}
        </dl>
      )}
    </SurfaceCard>
  );
}
