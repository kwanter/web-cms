"use client";

import { ScheduleCardList } from "@/components/public/schedule-card-list";
import { ScreenIntro, SidebarStack, SurfaceCard } from "@/components/public/shared";

import type { ScheduleScreenData } from "@/lib/cms-types";

function Pagination({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  if (lastPage <= 1) return null;

  const prevParams = new URLSearchParams();
  if (currentPage > 2) prevParams.set("page", String(currentPage - 1));
  const prevHref = prevParams.toString() ? `?${prevParams.toString()}` : "";

  return (
    <div className="schedule-pagination">
      <span className="schedule-pagination__info">
        Halaman {currentPage} dari {lastPage}
      </span>
      <div className="schedule-pagination__controls">
        {currentPage > 1 && (
          <a href={prevHref || "/jadwal-sidang"} className="schedule-pagination__btn">
            ← Sebelumnya
          </a>
        )}
        {currentPage < lastPage && (
          <a href={`/jadwal-sidang?page=${currentPage + 1}`} className="schedule-pagination__btn">
            Berikutnya →
          </a>
        )}
      </div>
    </div>
  );
}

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
          <SurfaceCard title="Penjelasan layanan pencarian jadwal sidang">
            <p className="plain-text">
              Pengunjung dapat mencari perkara berdasarkan nomor perkara, nama pihak,
              atau tanggal sidang dengan pengalaman yang sama seperti artboard Paper.
            </p>
          </SurfaceCard>
          <SurfaceCard title="Form pencarian perkara">
            <form className="search-form" method="get">
              <input type="text" name="keyword" placeholder="Nomor perkara / nama pihak" defaultValue={data.keyword} />
              <input type="date" name="date" defaultValue={data.date} />
              <button type="submit" className="button button--primary">
                Cari jadwal
              </button>
            </form>
          </SurfaceCard>
          <SurfaceCard title="Hasil integrasi SIPP">
            {data.items.length > 0 ? (
              <>
                <div className="schedule-results-header">
                  {data.pagination ? (
                    <span className="schedule-results-count">
                      {data.pagination.total} jadwal sidang
                    </span>
                  ) : (
                    <span className="schedule-results-count">
                      {data.items.length} jadwal sidang
                    </span>
                  )}
                </div>
                <ScheduleCardList items={data.items} />
                {data.pagination && data.pagination.lastPage > 1 && (
                  <Pagination
                    currentPage={data.pagination.currentPage}
                    lastPage={data.pagination.lastPage}
                  />
                )}
              </>
            ) : (
              <div className="embed-placeholder">
                <p>
                  {data.hasFilters
                    ? "Tidak ada jadwal sidang yang cocok dengan filter saat ini."
                    : "Belum ada jadwal sidang tersinkron untuk ditampilkan."}
                </p>
              </div>
            )}
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Panduan pencarian"
            items={[
              { title: "Masukkan nomor perkara lengkap untuk hasil paling akurat." },
              { title: "Gunakan nama pihak bila nomor belum tersedia." },
            ]}
          />
        </aside>
      </section>
    </div>
  );
}
