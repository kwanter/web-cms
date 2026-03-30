import Image from "next/image";
import Link from "next/link";

import { ApplicationCarousel } from "@/components/application-carousel";
import { CaseStatisticsChart } from "@/components/case-statistics-chart";
import { HomeTabs } from "@/components/home-tabs";
import { InnovationBannerSlider } from "@/components/innovation-banner-slider";
import { MaklumatLightbox } from "@/components/maklumat-lightbox";
import { SidebarInfoSlider } from "@/components/sidebar-info-slider";
import { YoutubeCarousel } from "@/components/youtube-carousel";
import {
  achievements as fallbackAchievements,
  heroPanels,
  latestAnnouncements,
  relatedArticles,
  relatedTopics,
  staticSidebar,
  unitContacts,
} from "@/data/site-content";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type {
  ApplicationsScreenData,
  ContactScreenData,
  DetailItem,
  GalleryScreenData,
  HomeScreenData,
  ListItem,
  ListingScreenData,
  MaklumatScreenData,
  MediaCard,
  PostDetailScreenData,
  ScheduleScreenData,
  StatItem,
  StaticPageScreenData,
  StatisticsScreenData,
  SurveyScreenData,
  SearchScreenData,
} from "@/lib/cms-types";

type ScreenIntroProps = {
  breadcrumb: string;
  title: string;
  description: string;
};

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function ScreenIntro({ breadcrumb, title, description }: ScreenIntroProps) {
  return (
    <section className="shell-inner screen-intro">
      <p className="screen-intro__breadcrumb">{breadcrumb}</p>
      <h1>{title}</h1>
      <p className="screen-intro__description">{description}</p>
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
  variant?: "stack" | "grid";
}) {
  return (
    <div className={variant === "grid" ? "card-grid" : "card-stack"}>
      {items.map((item) => (
        <CardWrapper
          key={`${item.title}-${item.href ?? item.meta ?? "item"}`}
          href={item.href}
          className="list-card"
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
          className="row-card"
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
            className="mini-card"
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

function MediaGrid({ items }: { items: MediaCard[] }) {
  return (
    <div className="media-grid media-grid--large">
      {items.map((item) => (
        <CardWrapper
          key={`${item.title}-${item.href ?? item.image}`}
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

      <section className="shell-inner home-hero">
        <div className="surface hero-main">
          <h1>{data.heroTitle}</h1>
          <p className="plain-text">{data.heroTagline}</p>

          <div className="hero-panels">
            {heroPanels.map((panel, index) => (
              <article key={panel.title} className="hero-panel">
                <Image
                  src="/assets/hero-cleaner.jpg"
                  alt="Hero layanan publik"
                  fill
                  sizes="(max-width: 900px) 100vw, 66vw"
                />
                <div className="hero-panel__overlay">
                  <span>{panel.eyebrow}</span>
                  <h2>{panel.title}</h2>
                  <p>{panel.description}</p>
                </div>
                {index === 0 ? <div className="hero-panel__glow" /> : null}
              </article>
            ))}
          </div>

          <ApplicationCarousel items={data.applicationSlides} />
        </div>

        <aside className="sidebar-column">
          <SurfaceCard compact>
            <SidebarInfoSlider items={data.sidebarSlides} />
          </SurfaceCard>
        </aside>
      </section>

      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Topik Terkini">
            <HomeTabs tabs={data.latestTopicTabs} />
          </SurfaceCard>
          <SurfaceCard title="Statistik Perkara">
            <StatGrid items={data.caseStatisticsHighlights} />
            <CaseStatisticsChart data={data.caseStatisticsChart} />
          </SurfaceCard>
          <SurfaceCard title="Galeri Foto/Video">
            <MediaGrid items={data.galleryItems} />
          </SurfaceCard>
        </div>

        <aside className="sidebar-column">
          <SidebarStack title="RSS MA & Badilum" items={data.rssItems} />
          <SidebarStack title="Jadwal Sidang Terkini" items={data.scheduleItems} />
          <SurfaceCard title="Banner Inovasi Sidebar" compact>
            <InnovationBannerSlider items={data.innovationBanners} />
          </SurfaceCard>
        </aside>
      </section>

      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Video terbaru kanal resmi">
            <YoutubeCarousel items={data.youtubeItems} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Prestasi / Sertifikat"
            items={data.achievementItems.length > 0 ? data.achievementItems : relatedArticles}
          />
        </aside>
      </section>
    </div>
  );
}

export function StaticPageScreen({ data }: { data: StaticPageScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard>
            <MetaList items={data.metaItems} />
          </SurfaceCard>
          <SurfaceCard title="Konten halaman">
            <div
              className="article-body"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.bodyHtml) }}
            />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack title="Panel samping" items={staticSidebar} />
        </aside>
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

      <section className="shell-inner two-column-grid">
        <div className="content-column">
          {data.featured ? (
            <SurfaceCard title="Featured Berita">
              <article className="featured-story">
                <div>
                  <p className="eyebrow">{data.featured.badge ?? "Berita unggulan"}</p>
                  <h1>{data.featured.title}</h1>
                  <p>{data.featured.description}</p>
                  <span>{data.featured.meta}</span>
                </div>
                {data.featured.href ? (
                  <Link href={data.featured.href} className="button button--primary">
                    Baca detail
                  </Link>
                ) : null}
              </article>
            </SurfaceCard>
          ) : null}
          <SurfaceCard title="Arsip konten">
            <LinkList items={data.items} variant="grid" />
          </SurfaceCard>
          <SurfaceCard compact>
            <div className="pagination-card">Pagination backend aktif</div>
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack title="Filter Kategori" items={relatedTopics} />
          <SidebarStack title="Topik Terkait" items={relatedTopics} />
          <SidebarStack title="Pengumuman Terbaru" items={latestAnnouncements} />
        </aside>
      </section>
    </div>
  );
}

export function NewsDetailScreen({ data }: { data: PostDetailScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard>
            <MetaList items={data.metaItems} />
          </SurfaceCard>
          <SurfaceCard title="Hero image / media utama">
            <div className="article-hero-image">
              <Image
                src={data.heroImage}
                alt={data.title}
                fill
                sizes="(max-width: 900px) 100vw, 66vw"
              />
            </div>
          </SurfaceCard>
          <SurfaceCard title="Body artikel panjang">
            <div
              className="article-body"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.bodyHtml) }}
            />
          </SurfaceCard>
          {data.mediaItems.length > 0 ? (
            <SurfaceCard title="Galeri media terkait">
              <LinkList items={data.mediaItems} variant="grid" />
            </SurfaceCard>
          ) : null}
          <SurfaceCard title="Berita terkait">
            <LinkList items={data.relatedItems} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack title="Info cepat artikel" items={data.relatedItems.slice(0, 2)} />
          <SidebarStack title="Arsip berita" items={data.relatedItems.slice(0, 3)} />
          <SidebarStack
            title="CTA layanan publik"
            items={relatedArticles}
          />
        </aside>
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

export function StatisticsScreen({ data }: { data: StatisticsScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="KPI summary">
            <StatGrid items={data.kpis} />
          </SurfaceCard>
          <SurfaceCard title="Chart utama">
            <CaseStatisticsChart data={data.chartPoints} />
          </SurfaceCard>
          <SurfaceCard title="Tabel rincian statistik">
            <MetaList items={data.details} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Keterangan sumber data"
            items={[
              { title: "Data bersumber dari endpoint statistik publik Laravel." },
              { title: "Pembaruan berlangsung mengikuti refresh CMS." },
            ]}
          />
          <SidebarStack title="Kontak bantuan" items={unitContacts} />
        </aside>
      </section>
    </div>
  );
}

export function MaklumatScreen({ data }: { data: MaklumatScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <SurfaceCard title="Penjelasan singkat maklumat pelayanan publik">
          {data.assets.length > 0 ? (
            <MaklumatLightbox assets={data.assets} />
          ) : (
            <div className="viewer-grid">
              <>
                <article className="viewer-panel">
                  <h3>Viewer Maklumat Pelayanan Publik</h3>
                  <p>Area viewer dokumen resmi dengan toolbar zoom dan aksi unduh.</p>
                </article>
                <article className="viewer-panel">
                  <h3>Viewer Maklumat Informasi Publik</h3>
                  <p>Menjaga pola dua kolom yang terlihat pada artboard Paper.</p>
                </article>
              </>
            </div>
          )}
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
        <SurfaceCard title="Galeri foto dan video">
          <MediaGrid items={data.items} />
        </SurfaceCard>
      </section>
    </div>
  );
}

export function SearchScreen({ data }: { data: SearchScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Hasil pencarian">
            {data.hasQuery ? (
              <DataRows items={data.results} />
            ) : (
              <p className="plain-text">
                Ketik kata kunci pada URL `?q=` untuk menjalankan pencarian publik.
              </p>
            )}
          </SurfaceCard>
          {data.hasQuery ? (
            <SurfaceCard compact>
              <div className="pagination-card">Hasil pencarian live dari backend</div>
            </SurfaceCard>
          ) : null}
        </div>
        <aside className="sidebar-column">
          <SidebarStack title="Filter tipe konten" items={relatedTopics} />
          <SidebarStack title="Saran pencarian lain" items={relatedArticles} />
        </aside>
      </section>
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
              <DataRows items={data.items} />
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
          <SidebarStack title="Kontak bantuan" items={unitContacts} />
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
        <SurfaceCard title="Daftar pengumuman">
          <DataRows items={data.featured ? [data.featured, ...data.items] : data.items} />
        </SurfaceCard>
        <SurfaceCard compact>
          <div className="pagination-card">Pagination backend aktif</div>
        </SurfaceCard>
      </section>
    </div>
  );
}

export function RelaasScreen({ data }: { data: ListingScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <SurfaceCard title="Relaas aktif">
          <DataRows items={data.featured ? [data.featured, ...data.items] : data.items} />
        </SurfaceCard>
        <SurfaceCard compact>
          <div className="pagination-card">Pagination backend aktif</div>
        </SurfaceCard>
      </section>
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
          <LinkList items={latestAnnouncements} />
        </SurfaceCard>
      </section>
    </div>
  );
}

export function AchievementScreen({ data }: { data: ListingScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        {data.featured ? (
          <SurfaceCard title="Prestasi unggulan">
            <article className="featured-story">
              <div>
                <p className="eyebrow">Prestasi unggulan</p>
                <h2>{data.featured.title}</h2>
                <p>{data.featured.description}</p>
                <span>{data.featured.meta}</span>
              </div>
            </article>
          </SurfaceCard>
        ) : null}
        <SurfaceCard title="Daftar prestasi">
          <LinkList
            items={
              data.items.length > 0
                ? data.items
                : fallbackAchievements
            }
            variant="grid"
          />
        </SurfaceCard>
        <SurfaceCard title="Dokumentasi penghargaan & tautan detail">
          <LinkList items={relatedArticles} />
        </SurfaceCard>
      </section>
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
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Informasi kantor">
            <MetaList items={data.details} />
          </SurfaceCard>
          <SurfaceCard title="Google Maps embed area">
            {data.mapEmbed ? (
              <div
                className="map-embed"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.mapEmbed) }}
              />
            ) : (
              <div className="embed-placeholder embed-placeholder--map">
                <p>Peta kantor akan ditempatkan di area ini.</p>
              </div>
            )}
          </SurfaceCard>
          <SurfaceCard title="Link APH & instansi terkait">
            <LinkList items={data.aphLinks.length > 0 ? data.aphLinks : unitContacts} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack title="Tautan media sosial" items={data.socialItems} />
          <SidebarStack
            title="FAQ kontak"
            items={[
              { title: "Bagaimana meminta informasi publik?" },
              { title: "Apakah layanan WhatsApp aktif di luar jam kerja?" },
            ]}
          />
        </aside>
      </section>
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
          <Link href="/jadwal-sidang" className="button button--ghost">
            Layanan Publik
          </Link>
        </div>
      </div>
    </section>
  );
}
