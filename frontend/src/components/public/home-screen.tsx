"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { ApplicationCarousel } from "@/components/application-carousel";
import { CaseStatisticsChart } from "@/components/case-statistics-chart";
import { HomeTabs } from "@/components/home-tabs";
import { InnovationBannerSlider } from "@/components/innovation-banner-slider";
import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { AchievementWidget, SurveySidebarWidget, UcapanWidget } from "@/components/public/home-widgets";
import { CardWrapper, StatGrid, SurfaceCard } from "@/components/public/shared";
import { RssSidebarWidget } from "@/components/rss-sidebar-widget";
import { YoutubeCarousel } from "@/components/youtube-carousel";

import type {
  GroupedStats,
  HomeScreenData,
  MaklumatCard,
  MediaCard,
  StatItem,
} from "@/lib/cms-types";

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
          <p>{data.excerpt}</p>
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
      <h1 className="sr-only">Pengadilan Negeri Tanah Grogot</h1>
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
