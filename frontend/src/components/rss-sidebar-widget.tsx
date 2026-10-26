"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { getRssFeed, type ApiRssFeedResponse } from "@/lib/cms-browser-client";
import { safeRemoteUrl } from "@/lib/cms-mappers/shared";

const SIDEBAR_PER_PAGE = 5;

type SidebarRssItem = ApiRssFeedResponse["data"][number];

const SOURCE_LABELS: Record<string, string> = {
  "Badilum": "Badilum",
  "Mahkamah Agung": "MA RI",
  "Pengumuman Badilum": "Badilum",
  "Pengumuman Mahkamah Agung RI": "MA RI",
};

const SOURCE_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  "Badilum": { bg: "rgba(141, 31, 22, 0.08)", text: "#8d1f16", dot: "#d45f22" },
  "Mahkamah Agung": { bg: "rgba(212, 95, 34, 0.08)", text: "#b8521a", dot: "#d45f22" },
  "Pengumuman Badilum": { bg: "rgba(141, 31, 22, 0.08)", text: "#8d1f16", dot: "#d45f22" },
  "Pengumuman Mahkamah Agung RI": { bg: "rgba(212, 95, 34, 0.08)", text: "#b8521a", dot: "#d45f22" },
};

function formatDate(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function SourceChip({ sourceName }: { sourceName: string }) {
  const colors = SOURCE_COLORS[sourceName] ?? { bg: "rgba(122,87,64,0.08)", text: "#5a4a3a", dot: "#b87a4a" };
  const label = SOURCE_LABELS[sourceName] ?? sourceName;

  return (
    <span
      className="sidebar-rss-chip"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      <span className="sidebar-rss-chip__dot" style={{ backgroundColor: colors.dot }} />
      {label}
    </span>
  );
}

function SidebarRssItemRow({ item }: { item: SidebarRssItem }) {
  // D1 (S1): feed-supplied link_url is validated at render time so a
  // malicious stored row (pre-dating the ingest fix) cannot become a
  // javascript: href. Invalid links render the same block as a plain
  // element — layout is unchanged.
  const linkUrl = safeRemoteUrl(item.link_url);
  const body = (
    <>
      <div className="sidebar-rss-item__header">
        <SourceChip sourceName={item.source_name} />
        <time className="sidebar-rss-item__date" dateTime={item.published_at ?? undefined}>
          {formatDate(item.published_at)}
        </time>
      </div>
      <span className="sidebar-rss-item__title">{item.title}</span>
      {linkUrl ? <span className="sr-only">(terbuka di tab baru)</span> : null}
    </>
  );

  return (
    <li className="sidebar-rss-item">
      {linkUrl ? (
        <a
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="sidebar-rss-item__link"
        >
          {body}
        </a>
      ) : (
        <div className="sidebar-rss-item__link">{body}</div>
      )}
    </li>
  );
}

function SidebarRssPagination({
  currentPage,
  lastPage,
  onPageChange,
}: {
  currentPage: number;
  lastPage: number;
  onPageChange: (page: number) => void;
}) {
  if (lastPage <= 1) return null;

  return (
    <div className="sidebar-rss-pagination">
      <button
        type="button"
        aria-label="Halaman sebelumnya"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        className="sidebar-rss-pagination__btn"
      >
        <ChevronLeft size={13} aria-hidden="true" />
        <span>Sebelumnya</span>
      </button>
      <span className="sidebar-rss-pagination__info">
        {currentPage} / {lastPage}
      </span>
      <button
        type="button"
        aria-label="Halaman berikutnya"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= lastPage}
        className="sidebar-rss-pagination__btn"
      >
        <span>Berikutnya</span>
        <ChevronRight size={13} aria-hidden="true" />
      </button>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <ul className="sidebar-rss-skeleton" aria-label="Memuat...">
      {Array.from({ length: 4 }).map((_, i) => (
        <li key={i} className="sidebar-rss-skeleton__item">
          <div className="sidebar-rss-skeleton__chip" />
          <div className="sidebar-rss-skeleton__title" />
          <div className="sidebar-rss-skeleton__line" />
        </li>
      ))}
    </ul>
  );
}

export function RssSidebarWidget() {
  const [feed, setFeed] = useState<ApiRssFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  // Guards against a stale response overwriting a newer one when paginating
  // quickly while a request is still in flight.
  const requestSeq = useRef(0);

  const fetchFeed = useCallback((page: number) => {
    const seq = ++requestSeq.current;
    return getRssFeed({ page, per_page: SIDEBAR_PER_PAGE }).then((res) => {
      if (seq !== requestSeq.current) return;
      setFeed(res);
    }).catch(() => {
      if (seq !== requestSeq.current) return;
      setFeed(null);
      setError(true);
    }).finally(() => {
      if (seq === requestSeq.current) setLoading(false);
    });
  }, []);

  useEffect(() => {
    void fetchFeed(1);
    return () => { requestSeq.current += 1; };
  }, [fetchFeed]);

  function retryFeed(page: number) {
    setLoading(true);
    setError(false);
    void fetchFeed(page);
  }

  function handlePageChange(page: number) {
    setCurrentPage(page);
    retryFeed(page);
  }

  return (
    <div className="sidebar-rss-widget">
      {loading ? (
        <LoadingSkeleton />
      ) : error ? (
        <div className="sidebar-rss-error" role="alert">
          <p>Berita eksternal tidak dapat dimuat.</p>
          <button type="button" className="sidebar-rss-error__retry" onClick={() => retryFeed(currentPage)}>
            Coba Lagi
          </button>
        </div>
      ) : feed && feed.data.length > 0 ? (
        <>
          <ul className="sidebar-rss-list">
            {feed.data.map((item) => (
              <SidebarRssItemRow key={item.id} item={item} />
            ))}
          </ul>
          <SidebarRssPagination
            currentPage={currentPage}
            lastPage={feed.meta.last_page}
            onPageChange={handlePageChange}
          />
        </>
      ) : (
        <p className="sidebar-rss-empty" role="status">Belum ada pengumuman.</p>
      )}
    </div>
  );
}
