"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { HomeTabs } from "@/components/home-tabs";
import { InnovationBannerSlider } from "@/components/innovation-banner-slider";
import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import {
  AchievementWidget,
  SurveySidebarWidget,
  UcapanWidget,
} from "@/components/public/home-widgets";
import { HomepageSlider } from "@/components/public/homepage-slider";
import { LanguageTranslator } from "@/components/public/language-translator";
import { PersonnelProfilesWidget } from "@/components/public/personnel-profiles-widget";
import { PublicBanner, ServiceGrid } from "@/components/public/public-frame";
import { CardWrapper, StatGrid, SurfaceCard } from "@/components/public/shared";
import {
  OfficialLinksWidget,
  ServiceHoursWidget,
  SidebarSearchForm,
  SocialLinksWidget,
  VisitorStatsWidget,
} from "@/components/public/supporting";
import { YoutubeCarousel } from "@/components/youtube-carousel";
import { resolveBrowserMediaUrl } from "@/lib/api-config";
import { getRecordSetting } from "@/lib/cms-mappers/shared";

import type {
  GroupedStats,
  HomeScreenData,
  ListItem,
  MaklumatCard,
  MediaCard,
  StatItem,
  TopicTab,
} from "@/lib/cms-types";
import type { PublicSupporting } from "@/lib/public-supporting";

const CaseStatisticsChart = dynamic(
  () => import("@/components/case-statistics-chart").then((m) => ({ default: m.CaseStatisticsChart })),
  { loading: () => <div className="chart-loading" role="status" aria-live="polite">Memuat grafik statistik…</div>, ssr: false },
);

function categoryLabel(category: string | null | undefined) {
  switch (category) {
    case "pidana": return "Pidana";
    case "perdata": return "Perdata";
    case "hukum": return "Hukum";
    default: return category ?? "—";
  }
}

// ── SK-127 home sections (Lampiran II order) ────────────────────────────

/** Settings passthrough reader kept local so client code does not import the
 * server mapper barrel. Unknown/blank values stay blank (honest empty). */
function settingString(settings: HomeScreenData["settings"], key: string): string {
  const value = settings?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function pickTopicItems(tabs: TopicTab[], id: string): ListItem[] {
  return tabs.find((tab) => tab.id === id)?.items ?? [];
}

/** Remaining topics that have no dedicated Lampiran II section (kegiatan,
 * relaas) stay reachable through the existing tabbed panel. */
function remainingTopics(tabs: TopicTab[]): TopicTab[] {
  const dedicated = new Set(["berita", "pengumuman"]);
  return tabs.filter((tab) => !dedicated.has(tab.id));
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG: Record<string, number> = {
  januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
  juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11,
};

/** Parses the mapper date prefix ("12 Maret 2026 • Penulis • Berita") into a
 * date block. Returns null for anything unparseable — no fabricated dates. */
function parseAnnouncementDate(meta: string | undefined): { day: string; monthYear: string } | null {
  if (!meta) return null;
  const match = meta.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!match) return null;
  const monthIndex = MONTHS_LONG[match[2].toLowerCase()];
  if (monthIndex === undefined) return null;
  return {
    day: match[1],
    monthYear: `${MONTHS_SHORT[monthIndex]} ${match[3]}`,
  };
}

function newsTileImage(item: ListItem): string | null {
  const resolved = item.image ? resolveBrowserMediaUrl(item.image) : null;
  return resolved && resolved.length > 0 ? resolved : null;
}

function NewsGrid({ items }: { items: ListItem[] }) {
  if (items.length === 0) {
    return <p className="home-section-empty">Belum ada berita yang dipublikasikan.</p>;
  }

  return (
    <div className="home-news-grid">
      {items.slice(0, 6).map((item, index) => {
        const image = newsTileImage(item);
        return (
          <CardWrapper key={`${item.title}-${item.href ?? ""}-${index}`} href={item.href} className="home-news-card">
            <div className="home-news-card__media">
              {image ? (
                <Image src={image} alt="" fill sizes="(max-width: 768px) 100vw, (max-width: 1100px) 50vw, 33vw" />
              ) : (
                <span className="home-news-card__media-fallback" aria-hidden="true" />
              )}
            </div>
            <h3>{item.title}</h3>
            {item.meta ? <p className="home-news-card__meta">{item.meta}</p> : null}
            {item.description ? <p className="home-news-card__excerpt">{item.description}</p> : null}
          </CardWrapper>
        );
      })}
    </div>
  );
}

function AnnouncementList({ items }: { items: ListItem[] }) {
  if (items.length === 0) {
    return <p className="home-section-empty">Belum ada pengumuman yang dipublikasikan.</p>;
  }

  return (
    <ul className="home-announcements">
      {items.map((item, index) => {
        const date = parseAnnouncementDate(item.meta);
        return (
          <li key={`${item.title}-${item.href ?? ""}-${index}`}>
            <CardWrapper href={item.href} className="home-announcements__row">
              {date ? (
                <span className="home-announcements__date" aria-hidden="true">
                  <span className="home-announcements__day">{date.day}</span>
                  <span className="home-announcements__month-year">{date.monthYear}</span>
                </span>
              ) : null}
              <span className="home-announcements__body">
                <span className="home-announcements__title">{item.title}</span>
                {/* Without a parseable date the mapper meta is shown as-is;
                    no date is ever invented. */}
                {item.meta ? <span className="home-announcements__meta">{item.meta}</span> : null}
              </span>
            </CardWrapper>
          </li>
        );
      })}
    </ul>
  );
}

/** Groups the configured RSS feed items by their real source (the first meta
 * segment written by the mapper, "Source • date"). Items whose meta carries
 * no recognizable source fall into an explicit "Lainnya" group. */
function groupRssBySource(items: ListItem[], sources: string[]): Array<{ source: string; items: ListItem[] }> {
  const groups = new Map<string, ListItem[]>(sources.map((source) => [source, []]));
  for (const item of items) {
    const source = item.meta?.split("•")[0].trim() || "Lainnya";
    if (sources.length > 0 && !groups.has(source)) continue;
    const bucket = groups.get(source);
    if (bucket) bucket.push(item);
    else groups.set(source, [item]);
  }
  return Array.from(groups, ([source, groupItems]) => ({ source, items: groupItems }));
}

function RssFeedGroups({ items, sources }: { items: ListItem[]; sources: string[] }) {
  const groups = groupRssBySource(items, sources);
  if (groups.length === 0) {
    return <p className="home-section-empty">Belum ada kabar RSS yang tersedia.</p>;
  }

  return (
    <div className="home-rss-groups">
      {groups.map((group) => (
        <div key={group.source} className="home-rss-group">
          <h3>{group.source}</h3>
          {group.items.length === 0 ? <p className="home-section-empty">Belum ada kabar yang tersedia.</p> : null}
          <ul>
            {group.items.map((item, index) => (
              <li key={`${item.title}-${item.href ?? ""}-${index}`}>
                <CardWrapper href={item.href} className="home-rss-group__row">
                  <span className="home-rss-group__title">{item.title}</span>
                  {item.meta ? (
                    <span className="home-rss-group__date">{item.meta.split("•").slice(1).join("•").trim()}</span>
                  ) : null}
                </CardWrapper>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ContactSection({ settings }: { settings: HomeScreenData["settings"] }) {
  const phone = settingString(settings, "phone");
  const email = settingString(settings, "email");
  const address = settingString(settings, "address");

  if (!phone && !email && !address) {
    return (
      <SurfaceCard title="Kontak">
        <p className="home-section-empty">Kontak resmi belum tersedia.</p>
      </SurfaceCard>
    );
  }

  return (
    <SurfaceCard title="Kontak">
      <ul className="home-contact">
        {address ? (
          <li>
            <span className="home-contact__label">Alamat</span>
            <span>{address}</span>
          </li>
        ) : null}
        {phone ? (
          <li>
            <span className="home-contact__label">Telepon</span>
            <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>
          </li>
        ) : null}
        {email ? (
          <li>
            <span className="home-contact__label">Surel</span>
            <a href={`mailto:${email}`}>{email}</a>
          </li>
        ) : null}
        {!address || !phone || !email ? (
          <li>
            <span className="home-contact__label">Lainnya</span>
            <span className="home-contact__missing">Data kontak lain belum tersedia.</span>
          </li>
        ) : null}
      </ul>
    </SurfaceCard>
  );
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
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  if (groups.keys.length === 0) return null;

  const activeIndex = Math.max(0, groups.keys.indexOf(selected));

  function handleTablistKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const keys = groups.keys;
    if (!keys.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    let next = activeIndex;
    if (e.key === "ArrowRight") next = (activeIndex + 1) % keys.length;
    else if (e.key === "ArrowLeft") next = (activeIndex - 1 + keys.length) % keys.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = keys.length - 1;
    setSelected(keys[next]);
    tabRefs.current[next]?.focus();
  }

  const items = groups.stats[selected] ?? [];
  const totals = sumMetrics(items);
  // Primary ledger: the numbers a citizen reads at a glance. Zero-valued
  // entries are hidden except Sisa, which is always meaningful.
  const primary: StatItem[] = [
    { label: "Sisa Bulan Lalu", value: String(totals.sisa_bulan_lalu), helper: "" },
    { label: "Masuk", value: String(totals.perkara_masuk), helper: "" },
    { label: "Putus", value: String(totals.putus), helper: "" },
    { label: "Minutasi", value: String(totals.minutasi), helper: "" },
    { label: "Belum Diminutasi", value: String(totals.belum_minutasi), helper: "" },
    { label: "Sisa", value: String(totals.sisa), helper: "" },
  ].filter((k) => k.value !== "0" || k.label === "Sisa" || k.label === "Belum Diminutasi");

  // Aggregate ledger bars — one per case-stage metric, mirroring the tiles.
  const chartData = [
    { label: "Sisa Bulan Lalu", value: totals.sisa_bulan_lalu, helper: "" },
    { label: "Masuk", value: totals.perkara_masuk, helper: "" },
    { label: "Putus", value: totals.putus, helper: "" },
    { label: "Minutasi", value: totals.minutasi, helper: "" },
    { label: "Belum Diminutasi", value: totals.belum_minutasi, helper: "" },
    { label: "Sisa", value: totals.sisa, helper: "" },
  ];

  return (
    <>
      {groups.keys.length > 1 && (
        <div className="stat-section__tabs" role="tablist" aria-label="Kategori perkara" onKeyDown={handleTablistKeyDown}>
          {groups.keys.map((key, i) => {
            const t = sumMetrics(groups.stats[key] ?? []);
            return (
              <button
                key={key}
                ref={(el) => { tabRefs.current[i] = el; }}
                type="button"
                role="tab"
                id={`stat-tab-${key}`}
                aria-selected={key === selected}
                aria-controls="stat-panel"
                tabIndex={key === selected ? 0 : -1}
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
      <div
        role="tabpanel"
        id="stat-panel"
        aria-labelledby={groups.keys.length > 1 ? `stat-tab-${selected}` : undefined}
      >
        <StatGrid items={primary} />
        <CaseStatisticsChart data={chartData} />
      </div>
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
              <Image src={card.image} alt={`${card.title} Pengadilan Negeri Tanah Grogot`} fill sizes="(max-width: 760px) 124px, (max-width: 1024px) 140px, 50vw" />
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
          <h2>{data.title}</h2>
          <span className="ketua-greeting-card__eyebrow">{data.subtitle}</span>
          <p>{data.excerpt}</p>
          <div className="ketua-greeting-card__footer">
            <div className="ketua-greeting-card__footer-row">
              <Link href={data.href} className="ketua-greeting-card__cta">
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
  supporting,
}: {
  data: HomeScreenData;
  /** SK-127 supporting sidebar data (view-only, from the homepage payload). */
  supporting?: PublicSupporting;
}) {
  // Computed per request on the server in the court's timezone (WITA) so the
  // schedule widget's SSR output and client hydration agree on "today".
  const witaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
  }).format(new Date());

  return (
    <div className="page-stack">
      {/* ── 1. Banner (Lampiran II) ─────────────────────────────── */}
      <PublicBanner image={data.heroImage} title="Pengadilan Negeri Tanah Grogot" />

      {/* ── 1b. Homepage information slider (Packet 1E) ─────────── */}
      <HomepageSlider section={data.homepageSlider} />

      {/* ── 2. Configured services, all visible at once ─────────── */}
      <ServiceGrid services={data.applicationSlides} />

      {/* ── 3. Main 75% + sidebar 25% ──────────────────────────── */}
      <section className="shell-inner two-column-grid two-column-grid--home">
        <div className="content-column">
          {/* Paired maklumat + ketua greeting (both preserve configured data) */}
          <div className="home-pair">
            {data.maklumatCards.length > 0 ? (
              <SurfaceCard>
                <MaklumatCards cards={data.maklumatCards} />
              </SurfaceCard>
            ) : null}
            <KetuaGreetingCard data={data.ketuaGreeting} />
          </div>

          <SurfaceCard title="Berita Terkini">
            <NewsGrid items={pickTopicItems(data.latestTopicTabs, "berita")} />
          </SurfaceCard>

          <SurfaceCard title="Pengumuman">
            <AnnouncementList items={pickTopicItems(data.latestTopicTabs, "pengumuman")} />
          </SurfaceCard>

          {remainingTopics(data.latestTopicTabs).length > 0 && (
            <SurfaceCard title="Topik Terkini" emphasis>
              <HomeTabs tabs={remainingTopics(data.latestTopicTabs)} />
            </SurfaceCard>
          )}

          {data.caseStatisticGroups.keys.length > 0 && (
            <div className="home-stat-panel">
              <SurfaceCard title="Statistik Perkara">
                <StatSection groups={data.caseStatisticGroups} />
              </SurfaceCard>
            </div>
          )}

          <SurfaceCard title="Kabar Peradilan (RSS)">
            <RssFeedGroups items={data.rssItems} sources={Object.keys(getRecordSetting(data.settings, "rss_sources"))} />
          </SurfaceCard>

          <div className="home-schedule-section">
            <SurfaceCard title="Jadwal Sidang Terkini" compact emphasis>
              <JadwalSidangWidget
                phone={typeof data.settings.phone === "string" && data.settings.phone ? data.settings.phone : undefined}
                defaultDate={witaToday}
              />
            </SurfaceCard>
          </div>

          <SurfaceCard title="Galeri Foto/Video">
            <MediaGrid items={data.galleryItems} />
          </SurfaceCard>

          <SurfaceCard title="Video terbaru kanal resmi">
            <YoutubeCarousel items={data.youtubeItems} />
          </SurfaceCard>

          <ContactSection settings={data.settings} />
        </div>

        <aside className="sidebar-column">
          {/* SK-127 supporting sidebar: search sits before the translation
              card so the translator stays directly above the hours card. */}
          <SidebarSearchForm />
          {/* The visible half of the shared public translation runtime (the
              runtime and provider host live in PublicChrome). Kept above the
              service-hour card so it stays the first thing in the stack. */}
          <LanguageTranslator />
          <ServiceHoursWidget settings={data.settings} />
          <SurveySidebarWidget items={data.surveyItems} formUrl={data.surveyFormUrl} />
          <SurfaceCard compact>
            <UcapanWidget items={data.pengumumanItems} />
          </SurfaceCard>
          <SurfaceCard compact>
            <p className="home-sidebar-stack__label">Inovasi &amp; Program</p>
            <InnovationBannerSlider items={data.innovationBanners} />
          </SurfaceCard>
          <PersonnelProfilesWidget profiles={data.personnelProfiles ?? []} />
          <SurfaceCard compact>
            <AchievementWidget items={data.achievementItems} />
          </SurfaceCard>
          {supporting ? (
            <>
              <OfficialLinksWidget links={supporting.officialLinks} />
              <SocialLinksWidget links={supporting.socialLinks} />
              <VisitorStatsWidget stats={supporting.visitorStats} />
            </>
          ) : null}
        </aside>
      </section>
    </div>
  );
}
