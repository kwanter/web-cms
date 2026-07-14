"use client";

import DOMPurify from "dompurify";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { getRssFeed, type ApiRssFeedResponse } from "@/lib/cms-browser-client";

const PER_PAGE = 10;

type RssFeedItem = ApiRssFeedResponse["data"][number];

function stripHtml(html: string | null | undefined): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, { ALLOWED_TAGS: [] }).slice(0, 200);
}

function formatDate(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function sourceBadge(source: string) {
  const color =
    source === "Pengumuman Badilum"
      ? "badge--red"
      : source === "Pengumuman Mahkamah Agung RI"
        ? "badge--amber"
        : "badge--gray";
  return <span className={`rss-item__badge ${color}`}>{source}</span>;
}

function Pagination({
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
    <div className="rss-pagination">
      <div className="rss-pagination__controls">
        {currentPage > 1 && (
          <button
            type="button"
            aria-label="Halaman sebelumnya"
            onClick={() => onPageChange(currentPage - 1)}
            className="rss-pagination__btn"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>
        )}
        <span className="rss-pagination__info">
          {currentPage} / {lastPage}
        </span>
        {currentPage < lastPage && (
          <button
            type="button"
            aria-label="Halaman berikutnya"
            onClick={() => onPageChange(currentPage + 1)}
            className="rss-pagination__btn"
          >
            <span>Berikutnya</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function RssItemCard({ item }: { item: RssFeedItem }) {
  return (
    <article className="rss-item">
      <div className="rss-item__header">
        {sourceBadge(item.source_name)}
        {item.published_at && (
          <time className="rss-item__date" dateTime={item.published_at}>
            {formatDate(item.published_at)}
          </time>
        )}
      </div>
      <h3 className="rss-item__title">
        <a
          href={item.link_url}
          target="_blank"
          rel="noopener noreferrer"
          className="rss-item__link"
        >
          {item.title}
        </a>
      </h3>
      {item.summary && (
        <p className="rss-item__summary">{stripHtml(item.summary)}…</p>
      )}
      <a
        href={item.link_url}
        target="_blank"
        rel="noopener noreferrer"
        className="rss-item__cta"
        aria-label={`Baca selengkapnya: ${item.title}`}
      >
        <ExternalLink size={14} aria-hidden="true" />
        <span>Baca Selengkapnya</span>
      </a>
    </article>
  );
}

function LoadingSkeleton() {
  return (
    <div className="rss-skeleton" aria-label="Memuat pengumuman...">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="rss-skeleton__item">
          <div className="rss-skeleton__badge" />
          <div className="rss-skeleton__title" />
          <div className="rss-skeleton__line" />
          <div className="rss-skeleton__line rss-skeleton__line--short" />
        </div>
      ))}
    </div>
  );
}

export function RssWidget() {
  const [activeSource, setActiveSource] = useState<string>("");
  const [feed, setFeed] = useState<ApiRssFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const widgetRef = useRef<HTMLDivElement>(null);

  const fetchFeed = useCallback(async (source: string, page: number) => {
    setLoading(true);
    try {
      const res = await getRssFeed({
        source: source || undefined,
        page,
        per_page: PER_PAGE,
      });
      setFeed(res);
    } catch {
      setFeed(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setCurrentPage(1);
    void fetchFeed(activeSource, 1);
  }, [activeSource, fetchFeed]);

  function handlePageChange(page: number) {
    setCurrentPage(page);
    void fetchFeed(activeSource, page);
    widgetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const tabs: { label: string; value: string }[] = [
    { label: "Semua Sumber", value: "" },
    { label: "Badilum", value: "Pengumuman Badilum" },
    { label: "Mahkamah Agung", value: "Pengumuman Mahkamah Agung RI" },
  ];

  return (
    <div className="rss-widget" ref={widgetRef}>
      {/* Source filter tabs */}
      <div className="rss-tabs" role="tablist" aria-label="Filter sumber pengumuman">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={activeSource === tab.value}
            onClick={() => setActiveSource(tab.value)}
            className={`rss-tab${activeSource === tab.value ? " rss-tab--active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Feed results */}
      <div className="rss-widget__results" role="tabpanel">
        {loading ? (
          <LoadingSkeleton />
        ) : feed && feed.data.length > 0 ? (
          <>
            <div className="rss-results-header">
              <span className="rss-results-count">
                {feed.meta.total} pengumuman
              </span>
            </div>
            <div className="rss-item-list">
              {feed.data.map((item) => (
                <RssItemCard key={item.id} item={item} />
              ))}
            </div>
            <Pagination
              currentPage={currentPage}
              lastPage={feed.meta.last_page}
              onPageChange={handlePageChange}
            />
          </>
        ) : (
          <p className="rss-widget__empty">
            Belum ada pengumuman dari sumber ini.
          </p>
        )}
      </div>
    </div>
  );
}
