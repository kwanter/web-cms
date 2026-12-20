"use client";

import Image from "next/image";
import Link from "next/link";

import { HomeTabs } from "@/components/home-tabs";
import { InnovationBannerSlider } from "@/components/innovation-banner-slider";
import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { HomeStatistics } from "@/components/public/home-statistics";
import {
  AchievementWidget,
  SurveySidebarWidget,
  UcapanWidget,
} from "@/components/public/home-widgets";
import { HomepageSlider } from "@/components/public/homepage-slider";
import { LanguageTranslator } from "@/components/public/language-translator";
import { PersonnelProfilesWidget } from "@/components/public/personnel-profiles-widget";
import { PublicBanner, ServiceGrid } from "@/components/public/public-frame";
import { CardWrapper, SurfaceCard } from "@/components/public/shared";
import {
  OfficialLinksWidget,
  ServiceHoursWidget,
  SidebarSearchForm,
  SocialLinksWidget,
  VisitorStatsWidget,
} from "@/components/public/supporting";
import { YoutubeCarousel } from "@/components/youtube-carousel";
import { resolveBrowserMediaUrl } from "@/lib/api-config";
import { categoryRoute, getRecordSetting } from "@/lib/cms-mappers/shared";

import type {
  HomeScreenData,
  ListItem,
  MaklumatCard,
  HomepageVideo,
  TopicTab,
} from "@/lib/cms-types";
import type { PublicSupporting } from "@/lib/public-supporting";

// ── SK-127 home sections (Lampiran II order) ────────────────────────────

function pickTopicItems(tabs: TopicTab[], id: string): ListItem[] {
  return tabs.find((tab) => tab.id === id)?.items ?? [];
}

/** Remaining topics that have no dedicated Lampiran II section (kegiatan,
 * relaas, artikel) stay reachable through the existing tabbed panel. */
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
    <ul className="home-announcements home-announcements--sidebar">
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

const videoSections = [
  { category: "ptsp", title: "Pelayanan Terpadu Satu Pintu" },
  { category: "zona_integritas", title: "Pembangunan Zona Integritas" },
] as const;

function HomeVideos({ items }: { items: HomepageVideo[] }) {
  return (
    <div className="home-videos grid min-w-0 gap-4 lg:grid-cols-2">
      {videoSections.map(({ category, title }) => {
        const video = items.find((item) => item.category === category);
        return (
          <SurfaceCard key={category} title={title}>
            {!video ? (
              <p>Video belum tersedia.</p>
            ) : video.type === "video_upload" ? (
              <video
                className="aspect-video w-full rounded-lg bg-black"
                aria-label={title}
                src={video.src}
                poster={video.poster}
                controls
                playsInline
                preload="metadata"
              />
            ) : (
              <iframe
                className="aspect-video w-full rounded-lg"
                title={title}
                src={video.src}
                loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            )}
          </SurfaceCard>
        );
      })}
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
  statisticsPeriod,
}: {
  data: HomeScreenData;
  /** SK-127 supporting sidebar data (view-only, from the homepage payload). */
  supporting?: PublicSupporting;
  statisticsPeriod?: string;
}) {
  // Computed per request on the server in the court's timezone (WITA) so the
  // schedule widget's SSR output and client hydration agree on "today".
  const witaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
  }).format(new Date());
  const witaPeriod = statisticsPeriod ?? witaToday.slice(0, 7);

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

          <SurfaceCard
            title="Berita Terkini"
            action={{ href: categoryRoute("berita"), label: "Lihat semua berita" }}
          >
            <NewsGrid items={pickTopicItems(data.latestTopicTabs, "berita")} />
          </SurfaceCard>

          {remainingTopics(data.latestTopicTabs).length > 0 && (
            <SurfaceCard title="Kegiatan, Relaas, dan Artikel" emphasis>
              <HomeTabs tabs={remainingTopics(data.latestTopicTabs)} />
            </SurfaceCard>
          )}

          <div className="home-stat-panel">
            <SurfaceCard title="Statistik Perkara">
              <HomeStatistics
                groups={data.caseStatisticGroups}
                currentPeriod={witaPeriod}
              />
            </SurfaceCard>
          </div>

          <SurfaceCard title="Kabar Peradilan">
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

          <HomeVideos items={data.galleryItems} />

          <SurfaceCard title="Video terbaru kanal resmi">
            <YoutubeCarousel items={data.youtubeItems} />
          </SurfaceCard>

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
          <SurfaceCard
            compact
            title="Pengumuman"
            action={{ href: categoryRoute("pengumuman"), label: "Lihat semua pengumuman" }}
          >
            <AnnouncementList items={pickTopicItems(data.latestTopicTabs, "pengumuman")} />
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
