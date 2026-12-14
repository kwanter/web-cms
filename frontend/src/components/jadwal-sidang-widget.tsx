"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { ScheduleCardList } from "@/components/public/schedule-card-list";
import { getJadwalSidang } from "@/lib/cms-browser-client";
import { mapScheduleScreenData } from "@/lib/cms-mappers";

import type { ScheduleScreenData } from "@/lib/cms-types";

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
    <div className="jadwal-widget-pagination">
      <div className="jadwal-widget-pagination__controls">
        {currentPage > 1 && (
          <button
            type="button"
            aria-label="Halaman sebelumnya"
            onClick={() => onPageChange(currentPage - 1)}
            className="jadwal-widget-pagination__btn"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>
        )}
        <span className="jadwal-widget-pagination__info">
          {currentPage} / {lastPage}
        </span>
        {currentPage < lastPage && (
          <button
            type="button"
            aria-label="Halaman berikutnya"
            onClick={() => onPageChange(currentPage + 1)}
            className="jadwal-widget-pagination__btn"
          >
            <span>Berikutnya</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="jadwal-widget__skeleton" role="status" aria-live="polite">
      <span className="sr-only">Memuat jadwal sidang…</span>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="jadwal-widget__skeleton-card">
          <div className="jadwal-widget__skeleton-line jadwal-widget__skeleton-line--wide" />
          <div className="jadwal-widget__skeleton-line" />
        </div>
      ))}
    </div>
  );
}

export function JadwalSidangWidget({
  phone,
  defaultDate,
}: {
  phone?: string;
  defaultDate?: string;
}) {
  const [items, setItems] = useState<ScheduleScreenData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // Default view is today's hearings only. The court-local date comes from
  // the server (WITA) so SSR and hydration agree. Clearing the input switches
  // to the backend's default upcoming window (today..+14d) for browsing.
  const [initialDate] = useState(defaultDate ?? "");
  const [dateFilter, setDateFilter] = useState(initialDate);
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const widgetRef = useRef<HTMLDivElement>(null);
  // Guards against a stale response overwriting a newer one when the date
  // changes while a request is still in flight.
  const requestSeq = useRef(0);

  const fetchSchedules = useCallback(
    (date: string | undefined, page: number) => {
      const seq = ++requestSeq.current;
      return getJadwalSidang({ date: date || undefined, page }).then((res) => {
        if (seq !== requestSeq.current) return;
        const pagination = "current_page" in res
          ? { currentPage: res.current_page, lastPage: res.last_page, perPage: res.per_page, total: res.total }
          : null;
        const mapped = mapScheduleScreenData(res.data, { date: date || undefined }, pagination);
        setItems(mapped);
        setLastPage(res.last_page);
      }).catch(() => {
        if (seq !== requestSeq.current) return;
        setItems(null);
        setError(true);
      }).finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
    },
    []
  );

  useEffect(() => {
    void fetchSchedules(initialDate || undefined, 1);
    return () => { requestSeq.current += 1; };
  }, [initialDate, fetchSchedules]);

  function requestSchedules(date: string, page: number) {
    setLoading(true);
    setError(false);
    void fetchSchedules(date || undefined, page);
  }

  function handleDateChange(date: string) {
    setDateFilter(date);
    setCurrentPage(1);
    requestSchedules(date, 1);
  }

  function handlePageChange(page: number) {
    setCurrentPage(page);
    requestSchedules(dateFilter, page);
    widgetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleRetry() {
    requestSchedules(dateFilter, currentPage);
  }

  return (
    <div className="jadwal-widget" ref={widgetRef}>
      <div className="jadwal-widget__filter">
        <label htmlFor="jadwal-date-filter" className="jadwal-widget__filter-label">
          Tanggal Sidang
        </label>
        <input
          id="jadwal-date-filter"
          type="date"
          value={dateFilter}
          onChange={(e) => handleDateChange(e.target.value)}
          className="jadwal-widget__date-input"
        />
      </div>
      <div className="jadwal-widget__results">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <div className="jadwal-widget__error" role="alert">
            <p className="jadwal-widget__error-title">Data jadwal tidak dapat dimuat.</p>
            <p className="jadwal-widget__error-hint">
              Periksa koneksi Anda lalu coba lagi
              {phone ? (
                <>
                  , atau hubungi sekretariat pengadilan di{" "}
                  <a href={`tel:${phone}`} className="jadwal-widget__error-phone">
                    {phone}
                  </a>
                </>
              ) : null}
              .
            </p>
            <button type="button" className="button button--ghost" onClick={handleRetry}>
              Coba Lagi
            </button>
          </div>
        ) : items && items.items.length > 0 ? (
          <>
            <ScheduleCardList items={items.items} />
            {lastPage > 1 && (
              <Pagination
                currentPage={currentPage}
                lastPage={lastPage}
                onPageChange={handlePageChange}
              />
            )}
            <Link
              href={dateFilter ? `/jadwal-sidang?date=${dateFilter}` : "/jadwal-sidang"}
              className="button button--ghost jadwal-widget__more"
            >
              Cari dengan nomor perkara atau nama pihak →
            </Link>
          </>
        ) : (
          <div className="jadwal-widget__empty-block" role="status">
            <p className="jadwal-widget__empty">
              {dateFilter
                ? dateFilter === defaultDate
                  ? "Tidak ada jadwal sidang hari ini. Pilih tanggal lain, atau cari dengan nomor perkara / nama pihak."
                  : "Tidak ada jadwal sidang pada tanggal ini. Coba tanggal lain, atau cari dengan nomor perkara / nama pihak."
                : "Tidak ada jadwal sidang dalam 14 hari ke depan. Coba cari dengan nomor perkara / nama pihak."}
            </p>
            <Link
              href={dateFilter ? `/jadwal-sidang?date=${dateFilter}` : "/jadwal-sidang"}
              className="button button--ghost"
            >
              Cari dengan nomor perkara atau nama pihak →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
