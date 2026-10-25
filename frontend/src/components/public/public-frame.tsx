import Image from "next/image";

import { ServiceTile } from "@/components/public/service-tile";

import type { QuickLink } from "@/lib/cms-types";

/**
 * Shared public frame pieces (SK-127): the hero banner and the services grid.
 * The home screen and every berita/pengumuman detail screen render the same
 * pair so navigation context survives into article pages (Lampiran II).
 *
 * Data honesty: services come exclusively from the configured quick links
 * already mapped by the homepage payload (`hero.quick_links`). No service is
 * invented here and an empty configuration renders an explicit empty state.
 */

export function PublicBanner({ image, title }: { image: string; title?: string }) {
  return (
    <section className="public-banner">
      <div className="public-banner__frame">
        <Image
          src={image}
          alt="Banner utama Pengadilan Negeri Tanah Grogot"
          fill
          priority
          sizes="(max-width: 760px) calc(100vw - 16px), (max-width: 1100px) calc(100vw - 24px), 1392px"
          className="public-banner__image"
        />
        {title ? <h1 className="sr-only">{title}</h1> : null}
      </div>
    </section>
  );
}

export function ServiceGrid({ services }: { services: QuickLink[] }) {
  return (
    <section className="public-services" aria-label="Layanan dan informasi">
      <div className="public-services__head">
        <h2>Layanan &amp; Informasi</h2>
      </div>
      {services.length === 0 ? (
        <p className="public-services__empty">
          Belum ada layanan yang dikonfigurasi pada CMS.
        </p>
      ) : (
        <ul className="public-services__grid">
          {services.map((service, index) => (
            <li key={`${service.title}-${service.href}-${index}`}>
              <ServiceTile service={service} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
