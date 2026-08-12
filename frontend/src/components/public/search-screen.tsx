"use client";

import { LinkList } from "@/components/public/shared";

import type { SearchScreenData } from "@/lib/cms-types";

export function SearchScreen({ data }: { data: SearchScreenData }) {
  return (
    <div className="page-stack">
      <div className="search-hero">
        <p className="search-hero__eyebrow">Pencarian</p>
        <h1 className="search-hero__title">Temukan konten</h1>
        <form method="get" action="/pencarian" className="search-hero__form">
          <div className="search-hero__input-wrap">
            <svg className="search-hero__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              name="q"
              defaultValue={data.query}
              placeholder="Cari berita, pengumuman, kegiatan..."
              className="search-hero__input"
              autoComplete="off"
            />
          </div>
        </form>
      </div>

      {data.hasQuery ? (
        <section className="shell-inner">
          <p className="search-results-count">
            {data.results.length > 0
              ? `${data.results.length} hasil untuk "${data.query}"`
              : null}
          </p>
          {data.results.length > 0 ? (
            <LinkList items={data.results} variant="editorial" />
          ) : (
            <div className="search-empty">
              <svg className="search-empty__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                <line x1="8" y1="11" x2="14" y2="11" />
              </svg>
              <p>Tidak ada hasil untuk &ldquo;{data.query}&rdquo;</p>
              <span>Coba kata kunci yang lebih singkat atau umum.</span>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
