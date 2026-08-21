import Link from "next/link";

import { CardWrapper, LinkList, ScreenIntro, SurfaceCard } from "@/components/public/shared";
import { resolveBrowserMediaUrl } from "@/lib/api-config";

import type { ListingScreenData } from "@/lib/cms-types";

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

function ListingPagination({ data }: { data: ListingScreenData }) {
  const current = data.current_page ?? 1;
  const last = data.last_page ?? 1;
  if (last <= 1) return null;

  return (
    <nav className="listing-pagination" aria-label="Navigasi halaman">
      {current > 1 ? (
        <Link href={`${data.basePath ?? ""}?page=${current - 1}`} className="listing-pagination__btn">
          ← Sebelumnya
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <span className="listing-pagination__info" aria-live="polite">
        Halaman {current} dari {last}
      </span>
      {current < last ? (
        <Link href={`${data.basePath ?? ""}?page=${current + 1}`} className="listing-pagination__btn">
          Berikutnya →
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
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

          {(data.items.length > 0 || data.featured) ? (
            <LinkList
              items={data.featured ? [data.featured, ...data.items] : data.items}
              variant="editorial"
            />
          ) : (
            <div className="listing-empty">Belum ada pengumuman dalam kategori ini.</div>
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
      <ListingPagination data={data} />
    </div>
  );
}

export function AchievementScreen({ data }: { data: ListingScreenData }) {
  const allItems = data.featured ? [data.featured, ...data.items] : data.items;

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
      <ListingPagination data={data} />
    </div>
  );
}
