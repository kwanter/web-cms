"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { getJadwalSidang } from "@/lib/cms-client";
import { mapScheduleScreenData } from "@/lib/cms-mappers";
import type { ScheduleScreenData, SippScheduleItem } from "@/lib/cms-types";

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

function ScheduleCard({ item }: { item: SippScheduleItem }) {
  return (
    <div className="jadwal-widget__card">
      <div className="jadwal-widget__card-header">
        <h3 className="jadwal-widget__card-title">{item.case_number}</h3>
        {item.courtroom && (
          <span className="jadwal-widget__card-badge">{item.courtroom}</span>
        )}
      </div>
      <p className="jadwal-widget__card-agenda">{item.agenda}</p>
      <div className="jadwal-widget__card-meta">
        <span>{item.hearing_date}</span>
        {item.hearing_time && <span> &middot; {item.hearing_time}</span>}
      </div>
      {item.parties_summary && (
        <p className="jadwal-widget__card-parties">{item.parties_summary}</p>
      )}
    </div>
  );
}

export function JadwalSidangWidget() {
  const [items, setItems] = useState<ScheduleScreenData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const widgetRef = useRef<HTMLDivElement>(null);

  const fetchSchedules = useCallback(
    async (date: string, page: number) => {
      setLoading(true);
      try {
        const res = await getJadwalSidang({ date, page });
        const mapped = mapScheduleScreenData(res.data, { date }, {
          currentPage: res.current_page,
          lastPage: res.last_page,
          perPage: res.per_page,
          total: res.total,
        });
        setItems(mapped);
        setLastPage(res.last_page);
      } catch {
        setItems(null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    setCurrentPage(1);
    void fetchSchedules(dateFilter, 1);
  }, [dateFilter, fetchSchedules]);

  function handlePageChange(page: number) {
    setCurrentPage(page);
    void fetchSchedules(dateFilter, page);
    widgetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
          onChange={(e) => setDateFilter(e.target.value)}
          className="jadwal-widget__date-input"
        />
      </div>
      <div className="jadwal-widget__results">
        {loading ? (
          <p className="jadwal-widget__loading">Memuat...</p>
        ) : items && items.items.length > 0 ? (
          <>
            <div className="schedule-results-header">
              <span className="schedule-results-count">
                {items.items.length} jadwal sidang
              </span>
            </div>
            {items.items.map((item, i) => (
              <ScheduleCard key={`${item.case_number}-${i}`} item={item} />
            ))}
            {lastPage > 1 && (
              <Pagination
                currentPage={currentPage}
                lastPage={lastPage}
                onPageChange={handlePageChange}
              />
            )}
          </>
        ) : (
          <p className="jadwal-widget__empty">
            Tidak ada jadwal sidang pada tanggal ini.
          </p>
        )}
      </div>
    </div>
  );
}
