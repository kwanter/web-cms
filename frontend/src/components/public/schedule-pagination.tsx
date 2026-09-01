"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

/**
 * Client pagination so prev/next hrefs carry the page's live query params —
 * any filter added later is preserved without touching a whitelist.
 * Suspense-wrapped because useSearchParams requires a boundary during
 * static prerendering.
 */
function SchedulePaginationInner({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  const searchParams = useSearchParams();

  if (lastPage <= 1) return null;

  const buildHref = (page: number) => {
    const next = new URLSearchParams(searchParams.toString());
    if (page > 1) {
      next.set("page", String(page));
    } else {
      next.delete("page");
    }
    const qs = next.toString();
    return qs ? `/jadwal-sidang?${qs}` : "/jadwal-sidang";
  };

  return (
    <div className="schedule-pagination">
      <span className="schedule-pagination__info">
        Halaman {currentPage} dari {lastPage}
      </span>
      <div className="schedule-pagination__controls">
        {currentPage > 1 ? (
          <a href={buildHref(currentPage - 1)} className="schedule-pagination__btn">
            ← Sebelumnya
          </a>
        ) : (
          <span aria-hidden="true" />
        )}
        {currentPage < lastPage ? (
          <a href={buildHref(currentPage + 1)} className="schedule-pagination__btn">
            Berikutnya →
          </a>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

export default function SchedulePagination({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  return (
    <Suspense fallback={null}>
      <SchedulePaginationInner currentPage={currentPage} lastPage={lastPage} />
    </Suspense>
  );
}
