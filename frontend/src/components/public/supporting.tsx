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
 * Home and detail share one widget. Both groups render through the same
 * markup so the court and PTSP blocks cannot drift apart visually. */
type ServiceHoursRow = { label: string; work: string; rest: string };

function ServiceHoursGroup({ heading, rows }: { heading: string; rows: ServiceHoursRow[] }) {
  return (
    <>
      <h3 className="service-hours__heading">{heading}</h3>
      <div className="jam-layanan">
        {rows.map((row) => (
          <div className="jam-layanan__row" key={row.label}>
            <span className="jam-layanan__day-label">
              <CalendarDays size={18} aria-hidden="true" />
              {row.label}
            </span>
            <div className="jam-layanan__hours-row">
              <Clock size={18} aria-hidden="true" />
              <span className="sr-only">Jam kerja: </span>
              <span>{row.work}</span>
            </div>
            <div className="jam-layanan__break-row">
              <Coffee size={18} aria-hidden="true" />
              <span>Istirahat: <span>{row.rest}</span></span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function ServiceHoursWidget({ settings }: { settings?: Record<string, unknown> }) {
  const read = (key: string, fallback: string) => {
    const value = settings?.[key];
    return typeof value === "string" && value.trim() ? value.trim() : fallback;
  };
  return (
    <SurfaceCard title="Jam Layanan">
      <ServiceHoursGroup
        heading="Jam Kerja Pengadilan"
        rows={[
          {
            label: "Senin — Kamis",
            work: read("court_work_hours_mon_thu", "Belum dikonfigurasi"),
            rest: read("court_break_hours_mon_thu", "Belum dikonfigurasi"),
          },
          {
            label: "Jumat",
            work: read("court_work_hours_fri", "Belum dikonfigurasi"),
            rest: read("court_break_hours_fri", "Belum dikonfigurasi"),
          },
        ]}
      />
      <ServiceHoursGroup
        heading="Jam Layanan PTSP"
        rows={[
          {
            label: "Senin — Kamis",
            work: read("service_hours_mon_thu", "08.00 — 16.00 WITA"),
            rest: read("break_hours_mon_thu", "12.00 — 13.00"),
          },
          {
            label: "Jumat",
            work: read("service_hours_fri", "08.00 — 16.00 WITA"),
            rest: read("break_hours_fri", "11.30 — 13.00"),
          },
        ]}
      />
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
