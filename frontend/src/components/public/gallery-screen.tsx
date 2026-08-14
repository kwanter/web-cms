"use client";

import Link from "next/link";

import { GalleryViewer } from "@/components/gallery-viewer";
import { ScreenIntro } from "@/components/public/shared";

import type { GalleryScreenData } from "@/lib/cms-types";

function GalleryPagination({ data }: { data: GalleryScreenData }) {
  const current = data.current_page ?? 1;
  const last = data.last_page ?? 1;
  if (last <= 1) return null;

  return (
    <nav className="listing-pagination" aria-label="Navigasi halaman">
      {current > 1 ? (
        <Link href={`/galeri?page=${current - 1}`} className="listing-pagination__btn">
          ← Sebelumnya
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <span className="listing-pagination__info" aria-live="polite">
        Halaman {current} dari {last}
      </span>
      {current < last ? (
        <Link href={`/galeri?page=${current + 1}`} className="listing-pagination__btn">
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
        <GalleryViewer items={data.items} />
      </section>
      <GalleryPagination data={data} />
    </div>
  );
}
