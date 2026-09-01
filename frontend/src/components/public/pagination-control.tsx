"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

/**
 * Shared prev/next pagination. Client component so hrefs carry the page's
 * live query params (filters, keywords) without a param whitelist.
 * classPrefix feeds the existing CSS class families
 * (listing-pagination*, schedule-pagination*).
 */
function PaginationControlInner({
  basePath,
  currentPage,
  lastPage,
  classPrefix,
}: {
  basePath: string;
  currentPage: number;
  lastPage: number;
  classPrefix: string;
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
    return qs ? `${basePath}?${qs}` : basePath || "/";
  };

  return (
    <nav className={classPrefix} aria-label="Navigasi halaman">
      {currentPage > 1 ? (
        <Link href={buildHref(currentPage - 1)} className={`${classPrefix}__btn`}>
          ← Sebelumnya
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <span className={`${classPrefix}__info`} aria-live="polite">
        Halaman {currentPage} dari {lastPage}
      </span>
      {currentPage < lastPage ? (
        <Link href={buildHref(currentPage + 1)} className={`${classPrefix}__btn`}>
          Berikutnya →
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}

export default function PaginationControl(props: {
  basePath: string;
  currentPage: number;
  lastPage: number;
  classPrefix: string;
}) {
  return (
    <Suspense fallback={null}>
      <PaginationControlInner {...props} />
    </Suspense>
  );
}
