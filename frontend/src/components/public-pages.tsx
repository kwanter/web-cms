"use client";

import { FileText, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { ApplicationCarousel } from "@/components/application-carousel";
import { CaseStatisticsChart } from "@/components/case-statistics-chart";
import { GalleryViewer } from "@/components/gallery-viewer";
import { HomeTabs } from "@/components/home-tabs";
import { InnovationBannerSlider } from "@/components/innovation-banner-slider";
import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { MaklumatLightbox } from "@/components/maklumat-lightbox";
import { ReadingProgress } from "@/components/reading-progress";
import { RssSidebarWidget } from "@/components/rss-sidebar-widget";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { YoutubeCarousel } from "@/components/youtube-carousel";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type {
  ApplicationsScreenData,
  ContactScreenData,
  DetailItem,
  GalleryScreenData,
  GroupedStats,
  HomeScreenData,
  ListItem,
  ListingScreenData,
  MaklumatCard,
  MaklumatScreenData,
  MediaCard,
  MediaGalleryItem,
  PostDetailScreenData,
  ScheduleScreenData,
  SippScheduleItem,
  StatItem,
  StaticPageScreenData,
  StatisticsScreenData,
  SurveyScreenData,
  SearchScreenData,
} from "@/lib/cms-types";


type ScreenIntroProps = {
  breadcrumb: string;
  title: string;
  description?: string;
};

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function ScreenIntro({ breadcrumb, title, description }: ScreenIntroProps) {
  return (
    <section className="shell-inner screen-intro">
      <p className="screen-intro__breadcrumb">{breadcrumb}</p>
      <h1>{title}</h1>
      {description ? <p className="screen-intro__description">{description}</p> : null}
    </section>
  );
}

function SurfaceCard({
  title,
  children,
  compact,
}: {
  title?: string;
  children: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <section className={compact ? "surface surface--compact" : "surface"}>
      {title ? <h2 className="surface__title">{title}</h2> : null}
      {children}
    </section>
  );
}

function MetaList({ items }: { items: DetailItem[] }) {
  return (
    <dl className="meta-list">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StatGrid({ items }: { items: StatItem[] }) {
  return (
    <div className="stat-grid">
      {items.map((item) => (
        <article key={item.label} className="stat-card">
          <p>{item.label}</p>
          <strong>{item.value}</strong>
          <span>{item.helper}</span>
        </article>
      ))}
    </div>
  );
}

function categoryLabel(category: string | null | undefined) {
  switch (category) {
    case "pidana": return "Pidana";
    case "perdata": return "Perdata";
    case "hukum": return "Hukum";
    default: return category ?? "—";
  }
}

type CaseTypeMetric = {
  sisa_bulan_lalu: number;
  perkara_masuk: number;
  putus: number;
  minutasi: number;
  belum_minutasi: number;
  sisa: number;
};

function sumMetrics(items: GroupedStats["stats"][string]): CaseTypeMetric {
  return items.reduce(
    (acc, s) => ({
      sisa_bulan_lalu: acc.sisa_bulan_lalu + s.sisa_bulan_lalu,
      perkara_masuk: acc.perkara_masuk + s.perkara_masuk,
      putus: acc.putus + s.putus,
      minutasi: acc.minutasi + s.minutasi,
      belum_minutasi: acc.belum_minutasi + s.belum_minutasi,
      sisa: acc.sisa + s.sisa,
    }),
    { sisa_bulan_lalu: 0, perkara_masuk: 0, putus: 0, minutasi: 0, belum_minutasi: 0, sisa: 0 },
  );
}

function StatSection({ groups }: { groups: GroupedStats }) {
  const [selected, setSelected] = useState(groups.keys[0] ?? "");
  if (groups.keys.length === 0) return null;

  const items = groups.stats[selected] ?? [];
  const totals = sumMetrics(items);
  const kpis: StatItem[] = [
    { label: "Sisa Bulan Lalu", value: String(totals.sisa_bulan_lalu), helper: "" },
    { label: "Masuk", value: String(totals.perkara_masuk), helper: "" },
    { label: "Putus", value: String(totals.putus), helper: "" },
    { label: "Minutasi", value: String(totals.minutasi), helper: "" },
    { label: "Belum Min.", value: String(totals.belum_minutasi), helper: "" },
    { label: "Sisa", value: String(totals.sisa), helper: "" },
  ].filter((k) => k.value !== "0" || k.label === "Sisa");

  const chartData = items.map((s) => ({
    label: s.classification,
    value: s.perkara_masuk,
    helper: `${s.period}`,
  }));

  return (
    <>
      {groups.keys.length > 1 && (
        <div className="stat-section__tabs">
          {groups.keys.map((key) => {
            const t = sumMetrics(groups.stats[key] ?? []);
            return (
              <button
                key={key}
                type="button"
                className={`stat-section__tab ${key === selected ? "stat-section__tab--active" : ""}`}
                onClick={() => setSelected(key)}
              >
                {categoryLabel(key)}
                <span className="stat-section__tab-count">{t.perkara_masuk} masuk</span>
              </button>
            );
          })}
        </div>
      )}
      <StatGrid items={kpis} />
      <CaseStatisticsChart data={chartData} />
    </>
  );
}

function CardWrapper({
  href,
  children,
  className,
}: {
  href?: string;
  children: React.ReactNode;
  className: string;
}) {
  if (!href) {
    return <article className={className}>{children}</article>;
  }

  if (isExternalHref(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

function LinkList({
  items,
  variant = "stack",
}: {
  items: ListItem[];
  variant?: "stack" | "grid" | "editorial";
}) {
  if (variant === "editorial") {
    return (
      <div className="listing-grid">
        {items.map((item) => (
          <CardWrapper
            key={`${item.title}-${item.href ?? item.meta ?? "item"}`}
            href={item.href}
            className={`listing-card ${item.href ? "lift-on-hover" : ""}`}
          >
            <div className="listing-card__thumb">
              <svg className="listing-card__thumb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21,15 16,10 5,21" />
              </svg>
            </div>
            <div className="listing-card__body">
              {item.badge ? <span className="listing-card__badge">{item.badge}</span> : null}
              <h3 className="listing-card__title">{item.title}</h3>
              {item.description ? <p className="listing-card__desc">{item.description}</p> : null}
              {item.meta ? <span className="listing-card__meta">{item.meta}</span> : null}
            </div>
          </CardWrapper>
        ))}
      </div>
    );
  }

  return (
    <div className={variant === "grid" ? "card-grid" : "card-stack"}>
      {items.map((item) => (
        <CardWrapper
          key={`${item.title}-${item.href ?? item.meta ?? "item"}`}
          href={item.href}
          className={`list-card ${item.href ? "lift-on-hover" : ""}`}
        >
          <div>
            <h3>{item.title}</h3>
            {item.description ? <p>{item.description}</p> : null}
          </div>
          {item.meta ? <span>{item.meta}</span> : null}
          {item.badge ? <b>{item.badge}</b> : null}
        </CardWrapper>
      ))}
    </div>
  );
}

function DataRows({ items }: { items: ListItem[] }) {
  return (
    <div className="rows-stack">
      {items.map((item) => (
        <CardWrapper
          key={`${item.title}-${item.href ?? item.meta ?? "row"}`}
          href={item.href}
          className={`row-card ${item.href ? "lift-on-hover" : ""}`}
        >
          <div>
            <h3>{item.title}</h3>
            {item.description ? <p>{item.description}</p> : null}
          </div>
          {item.meta ? <span>{item.meta}</span> : null}
        </CardWrapper>
      ))}
    </div>
  );
}

function SidebarStack({ title, items }: { title: string; items: ListItem[] }) {
  return (
    <SurfaceCard title={title} compact>
      <div className="card-stack">
        {items.map((item) => (
          <CardWrapper
            key={`${item.title}-${item.href ?? item.meta ?? "mini"}`}
            href={item.href}
            className={`mini-card ${item.href ? "lift-on-hover" : ""}`}
          >
            <h3>{item.title}</h3>
            {item.description ? <p>{item.description}</p> : null}
            {item.meta ? <span>{item.meta}</span> : null}
          </CardWrapper>
        ))}
      </div>
    </SurfaceCard>
  );
}

function SurveySidebarWidget({ items, formUrl }: { items: ListItem[]; formUrl?: string }) {
  const href = formUrl || "/survei";
  function getStripClass(title: string): string {
    const lower = title.toLowerCase();
    if (lower.includes("skm")) return "survey-widget__strip--skm";
    if (lower.includes("ipk")) return "survey-widget__strip--ipk";
    if (lower.includes("spkp")) return "survey-widget__strip--spkp";
    return "survey-widget__strip--default";
  }

  function getAcronym(title: string): string {
    const lower = title.toLowerCase();
    if (lower.includes("skm")) return "SKM";
    if (lower.includes("ipk")) return "IPK";
    if (lower.includes("spkp")) return "SPKP";
    return title.replace(/\s+/g, "").slice(0, 3).toUpperCase();
  }

  function getScore(title: string): string | null {
    const match = title.match(/\d+[.,]\d+/);
    return match ? match[0].replace(",", ".") : null;
  }

  return (
    <div className="survey-widget">
      <p className="survey-widget__title">Survei</p>
      {items.map((item, i) => {
        const score = getScore(item.title);
        return (
          <div key={`survey-${i}`} className="survey-widget__card">
            <div className={`survey-widget__strip ${getStripClass(item.title)}`} />
            <div className="survey-widget__body">
              <span className="survey-widget__acronym">{getAcronym(item.title)}</span>
              {score && <span className="survey-widget__score">{score}</span>}
              {item.description && (
                <p className="survey-widget__desc">{item.description}</p>
              )}
              {item.meta && (
                <span className="survey-widget__period">{item.meta}</span>
              )}
            </div>
          </div>
        );
      })}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="survey-widget__cta"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          <path d="M9 14l2 2 4-4" />
        </svg>
        Isi Survei
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="survey-widget__cta-arrow"
        >
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      </a>
    </div>
  );
}

function AchievementWidget({ items }: { items: ListItem[] }) {
  return (
    <div className="achievement-widget">
      <p className="achievement-widget__title">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="7" />
          <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
        </svg>
        Prestasi / Sertifikat
      </p>
      {items.map((item, i) => (
        <a
          key={`ach-${i}`}
          href={item.href}
          className="achievement-widget__card"
        >
          <div className="achievement-widget__strip" />
          <div className="achievement-widget__body">
            <span className="achievement-widget__name">{item.title}</span>
            {item.meta && <span className="achievement-widget__meta">{item.meta}</span>}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="achievement-widget__arrow">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </div>
        </a>
      ))}
      <Link href="/prestasi" className="achievement-widget__cta">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="7" />
          <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
        </svg>
        Lihat Semua
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="achievement-widget__cta-arrow">
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      </Link>
    </div>
  );
}

function UcapanWidget({ items }: { items: ListItem[] }) {
  return (
    <div className="ucapan-widget">
      <p className="ucapan-widget__title">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
        </svg>
        Ucapan Terkini
      </p>
      {items.map((item, i) => (
        <a
          key={`ucp-${i}`}
          href={item.href}
          className="ucapan-widget__card"
        >
          <div className="ucapan-widget__strip" />
          <div className="ucapan-widget__body">
            <span className="ucapan-widget__name">{item.title}</span>
            {item.meta && <span className="ucapan-widget__meta">{item.meta}</span>}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="ucapan-widget__arrow">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </div>
        </a>
      ))}
    </div>
  );
}

function formatDateId(dateStr: string): string {
  if (!dateStr) return "—";
  // API returns ISO timestamps like "2026-03-13T00:00:00.000000Z"
  // Extract just the date part to avoid corruption
  const datePart = dateStr.split("T")[0];
  const d = new Date(datePart + "T00:00:00");
  const dayName = d.toLocaleDateString("id-ID", { weekday: "short" });
  const dateFormatted = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${dayName}, ${dateFormatted}`;
}

function ScheduleCard({ item }: { item: SippScheduleItem }) {
  return (
    <article className="schedule-card">
      <div className="schedule-card__case">
        <span className="schedule-card__label">Nomor Perkara</span>
        <strong className="schedule-card__case-number">{item.case_number}</strong>
      </div>
      <div className="schedule-card__agenda">
        <span className="schedule-card__label">Agenda</span>
        <p className="schedule-card__agenda-text">{item.agenda}</p>
      </div>
      <div className="schedule-card__meta">
        <span className="schedule-card__date">{formatDateId(item.hearing_date)}</span>
        {item.courtroom && (
          <span className="schedule-card__room">{item.courtroom}</span>
        )}
      </div>
    </article>
  );
}

export function ScheduleCardList({ items }: { items: SippScheduleItem[] }) {
  if (items.length === 0) {
    return (
      <div className="schedule-empty">
        <p>Belum ada jadwal sidang tersinkronkan.</p>
      </div>
    );
  }
  return (
    <div className="schedule-list">
      {items.map((item, i) => (
        <ScheduleCard key={`${item.case_number}-${i}`} item={item} />
      ))}
    </div>
  );
}

function Pagination({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  if (lastPage <= 1) return null;

  const prevParams = new URLSearchParams();
  if (currentPage > 2) prevParams.set("page", String(currentPage - 1));
  const prevHref = prevParams.toString() ? `?${prevParams.toString()}` : "";

  return (
    <div className="schedule-pagination">
      <span className="schedule-pagination__info">
        Halaman {currentPage} dari {lastPage}
      </span>
      <div className="schedule-pagination__controls">
        {currentPage > 1 && (
          <a href={prevHref || "/jadwal-sidang"} className="schedule-pagination__btn">
            ← Sebelumnya
          </a>
        )}
        {currentPage < lastPage && (
          <a href={`/jadwal-sidang?page=${currentPage + 1}`} className="schedule-pagination__btn">
            Berikutnya →
          </a>
        )}
      </div>
    </div>
  );
}

function MediaGrid({ items }: { items: MediaCard[] }) {
  return (
    <div className="media-grid media-grid--large">
      {items.map((item, index) => (
        <CardWrapper
          key={`gallery-${index}-${item.title}`}
          href={item.href}
          className="gallery-card"
        >
          <Image src={item.image} alt={item.title} fill sizes="25vw" />
          <span>{item.title}</span>
        </CardWrapper>
      ))}
    </div>
  );
}

function MaklumatCards({ cards }: { cards: MaklumatCard[] }) {
  if (cards.length === 0) {
    return null;
  }

  return (
    <div className="maklumat-widget">
      <div className="maklumat-cards">
        {cards.map((card) => (
          <a key={card.id} href={card.href} className="maklumat-card">
            <div className="maklumat-card__image">
              <Image src={card.image} alt={`${card.title} Pengadilan Negeri Tanah Grogot`} fill sizes="(max-width: 768px) 100vw, 50vw" />
            </div>
            <div className="maklumat-card__content">
              {card.badge ? <span className="maklumat-card__badge">{card.badge}</span> : null}
              <h3>{card.title}</h3>
              {card.description ? <p>{card.description}</p> : null}
              <span className="maklumat-card__cta">{card.cta ?? "Lihat maklumat"} →</span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

function KetuaGreetingCard({ data }: { data: HomeScreenData["ketuaGreeting"] }) {
  if (!data.enabled) {
    return null;
  }

  return (
    <SurfaceCard>
      <article className="ketua-greeting-card">
        <div className="ketua-greeting-card__image" aria-hidden={!data.image}>
          {data.image ? (
            <Image src={data.image} alt={data.name} fill sizes="(max-width: 768px) 100vw, 220px" />
          ) : (
            <div className="ketua-greeting-card__placeholder">
              <span>PN</span>
              <strong>Tanah Grogot</strong>
            </div>
          )}
        </div>
        <div className="ketua-greeting-card__content">
          <span className="ketua-greeting-card__eyebrow">{data.subtitle}</span>
          <h2>{data.title}</h2>
          <p className="editorial-drop-cap">{data.excerpt}</p>
          <div className="ketua-greeting-card__footer" style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'stretch' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px' }}>
              <Link href={data.href} className="ketua-greeting-card__cta" style={{ margin: 0, paddingBottom: '6px' }}>
                Baca selengkapnya →
              </Link>
              <div className="greeting-sig-block">
                <div className="greeting-sig-line" />
                <span className="greeting-sig-name">{data.name}</span>
                {data.role !== data.name ? <span className="greeting-sig-title">{data.role}</span> : null}
              </div>
            </div>
          </div>
        </div>
      </article>
    </SurfaceCard>
  );
}

export function HomeScreen({
  data,
  forceStickyPreview = false,
}: {
  data: HomeScreenData;
  forceStickyPreview?: boolean;
}) {
  return (
    <div className="page-stack">
      {forceStickyPreview ? (
        <section className="shell-inner preview-banner">
          <p>Preview sticky state dari artboard `Homepage - Public (Sticky State)`.</p>
        </section>
      ) : null}

      <section className="home-hero-wrapper">
        <div className="home-hero-banner">
          <Image
            src={data.heroImage}
            alt="Banner utama Pengadilan Negeri Tanah Grogot"
            fill
            priority
            sizes="(max-width: 760px) calc(100vw - 16px), (max-width: 1100px) calc(100vw - 24px), 1392px"
            className="home-hero-banner__image"
          />
        </div>
      </section>

      <section className="home-apps-section-wrapper">
        <div className="home-apps-section">
          <p className="home-section-eyebrow">Layanan Bagi Masyarakat Umum</p>
          <ApplicationCarousel items={data.applicationSlides} />
        </div>
      </section>

      <section className="shell-inner two-column-grid two-column-grid--home">
        <div className="content-column">
          <SurfaceCard title="Topik Terkini">
            <HomeTabs tabs={data.latestTopicTabs} />
          </SurfaceCard>

          <KetuaGreetingCard data={data.ketuaGreeting} />

          {data.maklumatCards.length > 0 && (
            <SurfaceCard title="Maklumat Pelayanan">
              <MaklumatCards cards={data.maklumatCards} />
            </SurfaceCard>
          )}

          <SurfaceCard title="Jadwal Sidang Terkini" compact>
            <JadwalSidangWidget />
          </SurfaceCard>

          <div className="home-stat-panel">
            <SurfaceCard title="Statistik Perkara">
              <StatSection groups={data.caseStatisticGroups} />
            </SurfaceCard>
          </div>

          <SurfaceCard title="Galeri Foto/Video">
            <MediaGrid items={data.galleryItems} />
          </SurfaceCard>
        </div>

        <aside className="sidebar-column">
          <SurfaceCard title="Jam Layanan">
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
                  <span>{String(data.settings["service_hours_mon_thu"] ?? "08.00 — 16.00 WITA")}</span>
                </div>
                <div className="jam-layanan__break-row">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                    <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
                    <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
                    <line x1="6" y1="1" x2="6" y2="4" />
                    <line x1="10" y1="1" x2="10" y2="4" />
                    <line x1="14" y1="1" x2="14" y2="4" />
                  </svg>
                  <span>Istirahat {String(data.settings["break_hours_mon_thu"] ?? "12.00 — 13.00")}</span>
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
                  <span>{String(data.settings["service_hours_fri"] ?? "08.00 — 16.00 WITA")}</span>
                </div>
                <div className="jam-layanan__break-row">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                    <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
                    <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
                    <line x1="6" y1="1" x2="6" y2="4" />
                    <line x1="10" y1="1" x2="10" y2="4" />
                    <line x1="14" y1="1" x2="14" y2="4" />
                  </svg>
                  <span>Istirahat {String(data.settings["break_hours_fri"] ?? "11.30 — 13.00")}</span>
                </div>
              </div>
            </div>
          </SurfaceCard>
          <SurfaceCard title="Pengumuman MA & Badilum" compact>
            <RssSidebarWidget />
          </SurfaceCard>
          <SurveySidebarWidget items={data.surveyItems} formUrl={data.surveyFormUrl} />
          <UcapanWidget items={data.pengumumanItems} />
          <SurfaceCard title="Inovasi & Program" compact>
            <InnovationBannerSlider items={data.innovationBanners} />
          </SurfaceCard>
        </aside>
      </section>

      <section className="shell-inner two-column-grid two-column-grid--home">
        <div className="content-column">
          <SurfaceCard title="Video terbaru kanal resmi">
            <YoutubeCarousel items={data.youtubeItems} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <AchievementWidget items={data.achievementItems} />
        </aside>
      </section>
    </div>
  );
}

export function StaticPageScreen({ data }: { data: StaticPageScreenData }) {
  const isKetuaPage = data.variant === "ketua";

  return (
    <div className="page-stack">
      <ReadingProgress />
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner">
        <div className={isKetuaPage ? "content-column ketua-page" : "content-column"}>
          {isKetuaPage ? (
            <section className="ketua-page__profile" aria-label="Informasi Ketua Pengadilan">
              <div className="ketua-page__placeholder" aria-hidden="true">
                <span>
                  <strong>PN</strong>
                  <small>Tanah Grogot</small>
                </span>
              </div>
              <div className="ketua-page__profile-copy">
                <p className="ketua-page__eyebrow">Sambutan Pimpinan</p>
                <h2>Ketua Pengadilan Negeri Tanah Grogot</h2>
                <p>
                  Komitmen pelayanan peradilan yang terbuka, akuntabel, profesional,
                  dan mudah diakses masyarakat.
                </p>
              </div>
            </section>
          ) : null}

          <MetaList items={data.metaItems} />
          <article
            className={isKetuaPage ? "article-body ketua-page__article" : "article-body"}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.bodyHtml) }}
          />

          {isKetuaPage ? (
            <div className="ketua-page__actions">
              <Link href="/" className="button button--primary">
                Kembali ke Beranda
              </Link>
              <Link href="/hubungi-kami" className="button button--ghost">
                Hubungi Kami
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export function NewsListingScreen({ data }: { data: ListingScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner">
        <div className="content-column">
          {data.featured ? (
            <div className="listing-hero">
              <span className="listing-hero__eyebrow">
                {data.featured.badge ?? "Berita Unggulan"}
              </span>
              <h2 className="listing-hero__title">{data.featured.title}</h2>
              {data.featured.description ? (
                <p className="listing-hero__desc">{data.featured.description}</p>
              ) : null}
              {data.featured.meta ? (
                <div className="listing-hero__meta">{data.featured.meta}</div>
              ) : null}
              {data.featured.href ? (
                <Link href={data.featured.href} className="listing-hero__cta">
                  Baca selengkapnya →
                </Link>
              ) : null}
            </div>
          ) : null}

          {data.items.length > 0 ? (
            <LinkList items={data.items} variant="editorial" />
          ) : (
            <div className="listing-empty">Belum ada konten dalam kategori ini.</div>
          )}

          <div className="listing-footer">Halaman 1 dari 1</div>
        </div>
      </section>
    </div>
  );
}

function MediaGallery({ items }: { items: MediaGalleryItem[] }) {
  const [activeMedia, setActiveMedia] = useState<{ type: 'video' | 'pdf'; src: string; title?: string } | null>(null);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item, i) => {
          if (item.type === "video_embed") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveMedia({ type: 'video', src: item.embedUrl })}
                className="relative aspect-video overflow-hidden rounded-md bg-gray-900 flex items-center justify-center"
              >
                <Play className="h-8 w-8 text-white" />
                <span className="absolute bottom-1 left-1 text-xs text-white/80 truncate max-w-[90%]">{item.alt}</span>
              </button>
            );
          }

          if (item.type === "video_upload") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveMedia({ type: 'video', src: item.src })}
                className="relative aspect-video overflow-hidden rounded-md bg-gray-900 flex items-center justify-center"
              >
                <Play className="h-8 w-8 text-white" />
                <span className="absolute bottom-1 left-1 text-xs text-white/80 truncate max-w-[90%]">{item.alt}</span>
              </button>
            );
          }

          if (item.type === "pdf_viewer") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveMedia({ type: 'pdf', src: item.src, title: item.title })}
                className="relative aspect-video overflow-hidden rounded-md bg-red-50 flex items-center justify-center border border-red-200"
              >
                <FileText className="h-8 w-8 text-red-600" />
                <span className="absolute bottom-1 left-1 text-xs text-red-700 truncate max-w-[90%]">{item.alt}</span>
              </button>
            );
          }

          return (
            <div key={`media-${i}`} className="relative aspect-square overflow-hidden rounded-md">
              <Image src={item.src} alt={item.alt} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />
            </div>
          );
        })}
      </div>

      <Dialog open={activeMedia !== null} onOpenChange={(open) => { if (!open) setActiveMedia(null); }}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden">
          <DialogTitle className="sr-only">Media viewer</DialogTitle>
          {activeMedia && activeMedia.type === 'video' && (
            activeMedia.src.includes("youtube.com") || activeMedia.src.includes("youtu.be") ? (
              <iframe
                src={activeMedia.src}
                className="aspect-video w-full"
                allowFullScreen
              />
            ) : (
              <video
                src={activeMedia.src}
                controls
                autoPlay
                className="aspect-video w-full"
              />
            )
          )}
          {activeMedia && activeMedia.type === 'pdf' && (
            <iframe
              src={activeMedia.src}
              className="w-full h-[70vh]"
              style={{ border: 'none' }}
              title={activeMedia.title || 'PDF viewer'}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function NewsDetailScreen({ data }: { data: PostDetailScreenData }) {
  return (
    <div className="page-stack">
      <ReadingProgress />
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner">
        <div className="content-column">
          <MetaList items={data.metaItems} />
          {data.heroImage !== null ? (
            <figure className="article-hero-image">
              <Image
                src={data.heroImage}
                alt={data.title}
                fill
                sizes="(max-width: 900px) 100vw, 66vw"
                priority
              />
            </figure>
          ) : null}
          <article
            className="article-body"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.bodyHtml) }}
          />
          {data.mediaItems.length > 0 ? (
            <SurfaceCard title="Galeri media terkait">
              <MediaGallery items={data.mediaItems} />
            </SurfaceCard>
          ) : null}
          {data.relatedItems.length > 0 ? (
            <SurfaceCard title="Berita terkait">
              <LinkList items={data.relatedItems} />
            </SurfaceCard>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export function ApplicationsScreen({ data }: { data: ApplicationsScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <SurfaceCard title="Direktori aplikasi">
          <LinkList items={data.items} variant="grid" />
        </SurfaceCard>
      </section>
    </div>
  );
}

type StatsTableRow = {
  classification: string;
  sisa_bulan_lalu: number;
  perkara_masuk: number;
  putus: number;
  minutasi: number;
  belum_minutasi: number;
  sisa: number;
};

function StatisticsTable({ rows }: { rows: StatsTableRow[] }) {
  return (
    <div className="stats-table-wrapper">
      <table className="stats-table">
        <thead>
          <tr>
            <th>Klasifikasi</th>
            <th>Sisa Bulan Lalu</th>
            <th>Masuk</th>
            <th>Putus</th>
            <th>Minutasi</th>
            <th>Belum Min.</th>
            <th>Sisa</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.classification}>
              <td>{row.classification}</td>
              <td>{row.sisa_bulan_lalu}</td>
              <td>{row.perkara_masuk}</td>
              <td>{row.putus}</td>
              <td>{row.minutasi}</td>
              <td>{row.belum_minutasi}</td>
              <td>{row.sisa}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatisticsScreen({ data }: { data: StatisticsScreenData }) {
  const tableRows = data.rawStats.map((s) => ({
    classification: s.classification,
    sisa_bulan_lalu: s.sisa_bulan_lalu,
    perkara_masuk: s.perkara_masuk,
    putus: s.putus,
    minutasi: s.minutasi,
    belum_minutasi: s.belum_minutasi,
    sisa: s.sisa,
  }));

  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Statistik Per Kasus">
            <StatGrid items={data.kpis} />
          </SurfaceCard>
          <SurfaceCard title="Grafik perkara masuk">
            <CaseStatisticsChart data={data.chartPoints} />
          </SurfaceCard>
          {tableRows.length > 0 && (
            <SurfaceCard title="Tabel Rincian Perkara">
              <StatisticsTable rows={tableRows} />
            </SurfaceCard>
          )}
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Keterangan Kolom"
            items={[
              { title: "Sisa Bulan Lalu: perkara carry-over dari bulan sebelumnya." },
              { title: "Masuk: perkara baru yang регистрация bulan ini." },
              { title: "Putus: perkara yang telah diputus hakim." },
              { title: "Minutasi: berkas yang telah dimintakan minutasi ke panitera." },
              { title: "Belum Minutasi: putusan yang belum dimintakan minutasi." },
              { title: "Sisa: perkara yang belum putus dan belumerminutasi." },
            ]}
          />
        </aside>
      </section>
    </div>
  );
}

export function MaklumatScreen({ data }: { data: MaklumatScreenData }) {
  return (
    <div className="page-stack maklumat-page">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
      />
      <section className="shell-inner maklumat-page__section">
        <SurfaceCard title="Dokumen Maklumat Resmi">
          <MaklumatLightbox assets={data.assets} />
        </SurfaceCard>
      </section>
    </div>
  );
}

export function GalleryScreen({ data }: { data: GalleryScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <GalleryViewer items={data.items} />
      </section>
    </div>
  );
}

export function SearchScreen({ data }: { data: SearchScreenData }) {
  return (
    <div className="page-stack">
      <div className="search-hero">
        <p className="search-hero__eyebrow">Pencarian</p>
        <h1 className="search-hero__title">Temukan konten</h1>
        <form method="get" action="/pencarian" className="search-hero__form">
          <div className="search-hero__input-wrap">
            <svg className="search-hero__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              name="q"
              defaultValue={data.query}
              placeholder="Cari berita, pengumuman, kegiatan..."
              className="search-hero__input"
              autoComplete="off"
            />
          </div>
        </form>
      </div>

      {data.hasQuery ? (
        <section className="shell-inner">
          <p className="search-results-count">
            {data.results.length > 0
              ? `${data.results.length} hasil untuk “${data.query}”`
              : null}
          </p>
          {data.results.length > 0 ? (
            <LinkList items={data.results} variant="editorial" />
          ) : (
            <div className="search-empty">
              <svg className="search-empty__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                <line x1="8" y1="11" x2="14" y2="11" />
              </svg>
              <p>Tidak ada hasil untuk &ldquo;{data.query}&rdquo;</p>
              <span>Coba kata kunci yang lebih singkat atau umum.</span>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function ScheduleScreen({ data }: { data: ScheduleScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Penjelasan layanan pencarian jadwal sidang">
            <p className="plain-text">
              Pengunjung dapat mencari perkara berdasarkan nomor perkara, nama pihak,
              atau tanggal sidang dengan pengalaman yang sama seperti artboard Paper.
            </p>
          </SurfaceCard>
          <SurfaceCard title="Form pencarian perkara">
            <form className="search-form" method="get">
              <input type="text" name="keyword" placeholder="Nomor perkara / nama pihak" defaultValue={data.keyword} />
              <input type="date" name="date" defaultValue={data.date} />
              <button type="submit" className="button button--primary">
                Cari jadwal
              </button>
            </form>
          </SurfaceCard>
          <SurfaceCard title="Hasil integrasi SIPP">
            {data.items.length > 0 ? (
              <>
                <div className="schedule-results-header">
                  {data.pagination ? (
                    <span className="schedule-results-count">
                      {data.pagination.total} jadwal sidang
                    </span>
                  ) : (
                    <span className="schedule-results-count">
                      {data.items.length} jadwal sidang
                    </span>
                  )}
                </div>
                <ScheduleCardList items={data.items} />
                {data.pagination && data.pagination.lastPage > 1 && (
                  <Pagination
                    currentPage={data.pagination.currentPage}
                    lastPage={data.pagination.lastPage}
                  />
                )}
              </>
            ) : (
              <div className="embed-placeholder">
                <p>
                  {data.hasFilters
                    ? "Tidak ada jadwal sidang yang cocok dengan filter saat ini."
                    : "Belum ada jadwal sidang tersinkron untuk ditampilkan."}
                </p>
              </div>
            )}
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Panduan pencarian"
            items={[
              { title: "Masukkan nomor perkara lengkap untuk hasil paling akurat." },
              { title: "Gunakan nama pihak bila nomor belum tersedia." },
            ]}
          />
        </aside>
      </section>
    </div>
  );
}

export function AnnouncementScreen({ data }: { data: ListingScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <div className="content-column">
          {data.featured ? (
            <div className="listing-hero">
              <span className="listing-hero__eyebrow">
                {data.featured.badge ?? "Pengumuman Terbaru"}
              </span>
              <h2 className="listing-hero__title">{data.featured.title}</h2>
              {data.featured.description ? (
                <p className="listing-hero__desc">{data.featured.description}</p>
              ) : null}
              {data.featured.meta ? (
                <div className="listing-hero__meta">{data.featured.meta}</div>
              ) : null}
              {data.featured.href ? (
                <Link href={data.featured.href} className="listing-hero__cta">
                  Baca selengkapnya →
                </Link>
              ) : null}
            </div>
          ) : null}

          {(data.items.length > 0 || data.featured) ? (
            <LinkList
              items={data.featured ? [data.featured, ...data.items] : data.items}
              variant="editorial"
            />
          ) : (
            <div className="listing-empty">Belum ada pengumuman dalam kategori ini.</div>
          )}

          <div className="listing-footer">Halaman 1 dari 1</div>
        </div>
      </section>
    </div>
  );
}

export function RelaasScreen({ data }: { data: ListingScreenData }) {
  return (
    <div className="page-stack">
      <div className="listing-hero">
        <p className="listing-hero__eyebrow">Relaas Panggilan Sidang</p>
        <h1 className="listing-hero__title">{data.title}</h1>
      </div>
      <section className="shell-inner">
        {data.items.length > 0 ? (
          <LinkList
            items={data.featured ? [data.featured, ...data.items] : data.items}
            variant="editorial"
          />
        ) : (
          <p className="listing-empty">Belum ada relaas yang dipublikasikan.</p>
        )}
      </section>
      <div className="listing-footer">Panggilan relaas dipublikasikan berdasarkan data dari backend CMS.</div>
    </div>
  );
}

export function ProcurementScreen({ data }: { data: ListingScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <SurfaceCard title="Lelang aktif (ringkasan + status)">
          <DataRows items={data.featured ? [data.featured, ...data.items] : data.items} />
        </SurfaceCard>
        <SurfaceCard title="Arsip lelang terdahulu">
          {data.items.length > 0 ? (
            <LinkList items={data.items} />
          ) : (
            <p className="plain-text">Belum ada arsip lelang yang dipublikasikan.</p>
          )}
        </SurfaceCard>
      </section>
    </div>
  );
}

export function AchievementScreen({ data }: { data: ListingScreenData }) {
  const allItems = data.featured ? [data.featured, ...data.items] : data.items;
  const BACKEND = process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL || "http://localhost:8000";

  return (
    <div className="page-stack">
      <div className="listing-hero">
        <p className="listing-hero__eyebrow">Penghargaan &amp; Sertifikat</p>
        <h1 className="listing-hero__title">Prestasi &amp; Penghargaan</h1>
      </div>
      <section className="shell-inner">
        {allItems.length > 0 ? (
          <div className="prestasi-grid">
            {allItems.map((item) => {
              const imgSrc = item.image
                ? `${BACKEND}/storage/${item.image}`
                : null;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className="prestasi-card"
                >
                  {imgSrc ? (
                    <img src={imgSrc} alt={item.title} loading="lazy" />
                  ) : (
                    <div style={{ background: "var(--surface-alt, #f5f0eb)", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted, #999)" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
                    </div>
                  )}
                  <div className="prestasi-card__overlay">
                    <p className="prestasi-card__title">{item.title}</p>
                    {item.meta && <p className="prestasi-card__meta">{item.meta}</p>}
                  </div>
                </a>
              );
            })}
          </div>
        ) : (
          <p className="listing-empty">Belum ada prestasi yang dipublikasikan.</p>
        )}
      </section>
      <div className="listing-footer">Pengadilan Negeri Tanah Grogot — Melayani dengan Integritas</div>
    </div>
  );
}

export function SurveyScreen({ data }: { data: SurveyScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="KPI cards: SKM, IPK, SPKP">
            <StatGrid items={data.kpis} />
          </SurfaceCard>
          <SurfaceCard title="Grafik tren survei">
            <CaseStatisticsChart data={data.chartPoints} color="#15743b" />
          </SurfaceCard>
          <SurfaceCard title="Rincian indikator dan nilai">
            <MetaList items={data.details} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Interpretasi hasil"
            items={[
              { title: "Mayoritas responden menilai layanan sangat baik." },
              { title: "Akurasi informasi dan kecepatan layanan jadi indikator tertinggi." },
            ]}
          />
        </aside>
      </section>
    </div>
  );
}

export function ContactScreen({ data }: { data: ContactScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="contact-hero shell-inner">
        <h2>Informasi Kantor</h2>
        <dl className="contact-details">
          {data.details.map((d) => (
            <div key={d.label}>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="contact-map shell-inner">
        {data.mapEmbed ? (
          <div
            className="contact-map__embed"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.mapEmbed) }}
          />
        ) : (
          <div className="contact-map__placeholder">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <p>Peta lokasi kantor akan tampil di sini.</p>
          </div>
        )}
      </section>

      {data.socialItems.length > 0 && (
        <section className="contact-social shell-inner">
          <h2>Media Sosial</h2>
          <div className="contact-social__row">
            {data.socialItems.map((s) => (
              <a
                key={s.title}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="contact-social__pill"
              >
                {s.title}
              </a>
            ))}
          </div>
        </section>
      )}

      {data.aphLinks.length > 0 && (
        <section className="shell-inner contact-related-links">
          <h2 className="contact-section-title">Link APH &amp; Instansi Terkait</h2>
          <LinkList items={data.aphLinks} />
        </section>
      )}
    </div>
  );
}

export function NotFoundScreen() {
  return (
    <section className="shell-inner not-found-wrap">
      <div className="not-found-card">
        <p className="not-found-card__code">404</p>
        <h1>Halaman Tidak Ditemukan</h1>
        <p>
          Maaf, halaman yang Anda cari tidak tersedia. Silakan kembali ke
          beranda, buka pencarian, atau menuju layanan publik.
        </p>
        <div className="not-found-actions">
          <Link href="/" className="button button--primary">
            Kembali ke Beranda
          </Link>
          <Link href="/pencarian" className="button button--ghost">
            Buka Pencarian
          </Link>
        </div>
      </div>
    </section>
  );
}
