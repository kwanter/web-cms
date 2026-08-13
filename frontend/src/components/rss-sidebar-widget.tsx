"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { getRssFeed, type ApiRssFeedResponse } from "@/lib/cms-browser-client";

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
  return (
    <li className="sidebar-rss-item">
      <a
        href={item.link_url}
        target="_blank"
        rel="noopener noreferrer"
        className="sidebar-rss-item__link"
        aria-label={item.title}
      >
        <div className="sidebar-rss-item__header">
          <SourceChip sourceName={item.source_name} />
          <time className="sidebar-rss-item__date" dateTime={item.published_at ?? undefined}>
            {formatDate(item.published_at)}
          </time>
        </div>
        <span className="sidebar-rss-item__title">{item.title}</span>
      </a>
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
  const [currentPage, setCurrentPage] = useState(1);

  const fetchFeed = useCallback(async (page: number) => {
    setLoading(true);
    try {
      const res = await getRssFeed({ page, per_page: SIDEBAR_PER_PAGE });
      setFeed(res);
    } catch {
      setFeed(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchFeed(1);
  }, [fetchFeed]);

  function handlePageChange(page: number) {
    setCurrentPage(page);
    void fetchFeed(page);
  }

  return (
    <div className="sidebar-rss-widget">
      {loading ? (
        <LoadingSkeleton />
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
        <p className="sidebar-rss-empty">Belum ada pengumuman.</p>
      )}
    </div>
  );
}
