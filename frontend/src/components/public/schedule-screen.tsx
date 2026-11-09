"use client";

import { ScheduleCardList } from "@/components/public/schedule-card-list";
import SchedulePagination from "@/components/public/schedule-pagination";
import { ScreenIntro, SurfaceCard } from "@/components/public/shared";

import type { ScheduleScreenData } from "@/lib/cms-types";

export function ScheduleScreen({ data }: { data: ScheduleScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard>
            <form className="search-form" method="get">
              <div className="search-form__field">
                <label htmlFor="jadwal-keyword">Nomor perkara / nama pihak</label>
                <input
                  id="jadwal-keyword"
                  type="text"
                  name="keyword"
                  placeholder="Nomor perkara / nama pihak"
                  defaultValue={data.keyword}
                />
              </div>
              <div className="search-form__field">
                <label htmlFor="jadwal-date">Tanggal sidang</label>
                <input id="jadwal-date" type="date" name="date" defaultValue={data.date} />
              </div>
              <button type="submit" className="button button--primary">
                Cari jadwal
              </button>
            </form>
          </SurfaceCard>
          <SurfaceCard>
            <div className="schedule-results-header">
              {data.pagination ? (
                <span className="schedule-results-count" aria-live="polite">
                  {data.pagination.total} jadwal sidang ditemukan
                </span>
              ) : (
                <span className="schedule-results-count" aria-live="polite">
                  {data.items.length} jadwal sidang ditemukan
                </span>
              )}
              {data.hasFilters && (
                <a href="/jadwal-sidang" className="button button--ghost schedule-results-reset">
                  Hapus filter
                </a>
              )}
            </div>
            {data.items.length > 0 ? (
              <ScheduleCardList items={data.items} />
            ) : data.hasFilters ? (
              <div className="embed-placeholder">
                <p>Tidak ada jadwal sidang yang cocok dengan filter saat ini.</p>
              </div>
            ) : (
              <div className="embed-placeholder">
                <p>Belum ada jadwal sidang tersinkron untuk ditampilkan.</p>
              </div>
            )}
            {/* Outside the item branch: an empty slice must still offer a way
                back to a page that has rows. */}
            {data.pagination && data.pagination.lastPage > 1 && (
              <SchedulePagination
                currentPage={data.pagination.currentPage}
                lastPage={data.pagination.lastPage}
              />
            )}
          </SurfaceCard>
        </div>
      </section>
    </div>
  );
}
