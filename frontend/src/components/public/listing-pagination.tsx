"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import type { ListingScreenData } from "@/lib/cms-types";

/**
 * Client pagination so prev/next hrefs carry whatever query params are live
 * (filters, keywords), not just ?page=. Wrapped in Suspense because
 * useSearchParams requires a boundary during static prerendering.
 */
function ListingPaginationInner({ data }: { data: ListingScreenData }) {
  const current = data.current_page ?? 1;
  const last = data.last_page ?? 1;
  const searchParams = useSearchParams();

  if (last <= 1) return null;

  const buildHref = (page: number) => {
    const next = new URLSearchParams(searchParams.toString());
    if (page > 1) {
      next.set("page", String(page));
    } else {
      next.delete("page");
    }
    const qs = next.toString();
    const base = data.basePath ?? "";
    return qs ? `${base}?${qs}` : base || "/";
  };

  return (
    <nav className="listing-pagination" aria-label="Navigasi halaman">
      {current > 1 ? (
        <Link href={buildHref(current - 1)} className="listing-pagination__btn">
          ← Sebelumnya
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <span className="listing-pagination__info" aria-live="polite">
        Halaman {current} dari {last}
      </span>
      {current < last ? (
        <Link href={buildHref(current + 1)} className="listing-pagination__btn">
          Berikutnya →
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}

export default function ListingPagination({ data }: { data: ListingScreenData }) {
  return (
    <Suspense fallback={null}>
      <ListingPaginationInner data={data} />
    </Suspense>
  );
}
