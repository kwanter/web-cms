"use client";

import dynamic from "next/dynamic";

import { ScreenIntro, SidebarStack, StatGrid, SurfaceCard } from "@/components/public/shared";

const CaseStatisticsChart = dynamic(
  () => import("@/components/case-statistics-chart").then((m) => ({ default: m.CaseStatisticsChart })),
  { loading: () => <div className="chart-loading" role="status" aria-live="polite">Memuat grafik statistik…</div>, ssr: false },
);

import type { StatisticsScreenData } from "@/lib/cms-types";

type StatsTableRow = {
  id: number;
  classification: string;
  sisa_bulan_lalu: number;
  perkara_masuk: number;
  putus: number;
  minutasi: number;
  belum_minutasi: number;
  sisa: number;
};

function StatisticsTable({ rows }: { rows: StatsTableRow[] }) {
  return (
    <div className="stats-table-wrapper" role="region" aria-label="Tabel Rincian Perkara" tabIndex={0}>
      <table className="stats-table">
        <thead>
          <tr>
            <th>Klasifikasi</th>
            <th>Sisa Bulan Lalu</th>
            <th>Masuk</th>
            <th>Putus</th>
            <th>Minutasi</th>
            <th>Belum Diminutasi</th>
            <th>Sisa</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.classification}</td>
              <td>{row.sisa_bulan_lalu}</td>
              <td>{row.perkara_masuk}</td>
              <td>{row.putus}</td>
              <td>{row.minutasi}</td>
              <td>{row.belum_minutasi}</td>
              <td>{row.sisa}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatisticsScreen({ data }: { data: StatisticsScreenData }) {
  const tableRows = data.rawStats.map((s, index) => ({
    id: s.id ?? index,
    classification: s.classification,
    sisa_bulan_lalu: s.sisa_bulan_lalu,
    perkara_masuk: s.perkara_masuk,
    putus: s.putus,
    minutasi: s.minutasi,
    belum_minutasi: s.belum_minutasi,
    sisa: s.sisa,
  }));

  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="Statistik Per Kasus">
            <StatGrid items={data.kpis} />
          </SurfaceCard>
          <SurfaceCard title="Grafik perkara masuk">
            <CaseStatisticsChart data={data.chartPoints} />
          </SurfaceCard>
          {tableRows.length > 0 && (
            <SurfaceCard title="Tabel Rincian Perkara">
              <StatisticsTable rows={tableRows} />
            </SurfaceCard>
          )}
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Keterangan Kolom"
            items={[
              { title: "Sisa Bulan Lalu: perkara yang dibawa dari bulan sebelumnya." },
              { title: "Masuk: perkara baru yang didaftar pada bulan ini." },
              { title: "Putus: perkara yang telah diputus hakim." },
              { title: "Minutasi: berkas putusan yang telah dicatat resmi di panitera." },
              { title: "Belum Diminutasi: putusan yang belum dicatat resmi di panitera." },
              { title: "Sisa: perkara yang belum diputus dan belum diminutasi." },
            ]}
          />
        </aside>
      </section>
    </div>
  );
}
