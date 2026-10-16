import Link from "next/link";

import ListingPagination from "@/components/public/listing-pagination";
import { CardWrapper, LinkList, ScreenIntro, SurfaceCard } from "@/components/public/shared";
import { resolveBrowserMediaUrl } from "@/lib/api-config";

import type { ListingScreenData } from "@/lib/cms-types";

// The mapper's contract: on page 1 a category with exactly one post carries
// it as `featured` with an empty items slice. "Category is empty" therefore
// means BOTH are missing — gating on items alone renders a false empty
// message beneath the featured hero.
function hasListableContent(data: ListingScreenData): boolean {
  return Boolean(data.featured) || data.items.length > 0;
}

function DataRows({ items }: { items: ListingScreenData["items"] }) {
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

// The mapper owns the featured contract: featured exists only on page 1 and
// never also appears in items. Screens render it in exactly one place.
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

          {hasListableContent(data) ? (
            <LinkList items={data.items} variant="editorial" />
          ) : (
            <div className="listing-empty">Belum ada konten dalam kategori ini. Lihat <Link href="/berita">semua berita</Link> atau kembali ke <Link href="/">Beranda</Link>.</div>
          )}

          <ListingPagination data={data} />
        </div>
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

          {hasListableContent(data) ? (
            <LinkList items={data.items} variant="editorial" />
          ) : (
            <div className="listing-empty">Belum ada pengumuman dalam kategori ini. Lihat <Link href="/pengumuman">semua pengumuman</Link> atau kembali ke <Link href="/">Beranda</Link>.</div>
          )}

          <ListingPagination data={data} />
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
        <p className="listing-hero__desc">Salinan resmi panggilan sidang yang diterbitkan pengadilan.</p>
      </div>
      <section className="shell-inner">
        {data.items.length > 0 || data.featured ? (
          <LinkList
            items={data.featured ? [data.featured, ...data.items] : data.items}
            variant="editorial"
          />
        ) : (
          <p className="listing-empty">Belum ada relaas yang dipublikasikan. Lihat <Link href="/relaas">arsip relaas</Link> atau kembali ke <Link href="/">Beranda</Link>.</p>
        )}
      </section>
      <div className="listing-footer">Relaas panggilan sidang dipublikasikan oleh Pengadilan Negeri Tanah Grogot.</div>
      <ListingPagination data={data} />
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
        {data.featured ? (
          <SurfaceCard title="Lelang terbaru">
            <DataRows items={[data.featured]} />
          </SurfaceCard>
        ) : null}
        <SurfaceCard title="Arsip lelang">
          {hasListableContent(data) ? (
            <LinkList items={data.items} />
          ) : (
            <p className="plain-text">Belum ada arsip lelang yang dipublikasikan.</p>
          )}
        </SurfaceCard>
      </section>
      <ListingPagination data={data} />
    </div>
  );
}

export function AchievementScreen({ data }: { data: ListingScreenData }) {
  const allItems = data.featured ? [data.featured, ...data.items] : data.items;
  const footerTagline = data.footerTagline?.trim() ? data.footerTagline.trim() : null;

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
              const imgSrc = resolveBrowserMediaUrl(item.image);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className="prestasi-card"
                >
                  {imgSrc ? (
                    // Prestasi grid sizes via CSS; next/image would need
                    // per-breakpoint fill containers for no measured gain.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imgSrc} alt={item.title} loading="lazy" />
                  ) : (
                    <div className="prestasi-card__thumb-placeholder">
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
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
          <p className="listing-empty">Belum ada prestasi yang dipublikasikan. Lihat <Link href="/prestasi">arsip prestasi</Link> atau kembali ke <Link href="/">Beranda</Link>.</p>
        )}
      </section>
      <div className="listing-footer">Pengadilan Negeri Tanah Grogot{footerTagline ? ` — ${footerTagline}` : null}</div>
      <ListingPagination data={data} />
    </div>
  );
}
