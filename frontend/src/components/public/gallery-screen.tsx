"use client";

import Link from "next/link";

import { GalleryViewer } from "@/components/gallery-viewer";
import { ScreenIntro } from "@/components/public/shared";
import { pageHref } from "@/lib/public-page";

import type { GalleryScreenData, GalleryType } from "@/lib/cms-types";

/** Keeps the active tab on the URL, so paging never drops the filter. */
function tabFilter(activeType: GalleryType): Record<string, string | undefined> {
  return { type: activeType === "all" ? undefined : activeType };
}

function GalleryPagination({ data }: { data: GalleryScreenData }) {
  const current = data.current_page ?? 1;
  const last = data.last_page ?? 1;
  if (last <= 1) return null;

  const filters = tabFilter(data.activeType);

  return (
    <nav className="listing-pagination" aria-label="Navigasi halaman">
      {current > 1 ? (
        <Link href={pageHref("/galeri", current - 1, filters)} className="listing-pagination__btn">
          ← Sebelumnya
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <span className="listing-pagination__info" aria-live="polite">
        Halaman {current} dari {last}
      </span>
      {current < last ? (
        <Link href={pageHref("/galeri", current + 1, filters)} className="listing-pagination__btn">
          Berikutnya →
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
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
        <GalleryViewer
          items={data.items}
          activeType={data.activeType}
          counts={data.counts}
        />
      </section>
      <GalleryPagination data={data} />
    </div>
  );
}
