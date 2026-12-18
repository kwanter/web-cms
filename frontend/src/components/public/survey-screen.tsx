"use client";

import dynamic from "next/dynamic";

import { MetaList, ScreenIntro, SidebarStack, StatGrid, SurfaceCard } from "@/components/public/shared";

const CaseStatisticsChart = dynamic(
  () => import("@/components/case-statistics-chart").then((m) => ({ default: m.CaseStatisticsChart })),
  { loading: () => <div className="chart-loading" role="status" aria-live="polite">Memuat grafik survei…</div>, ssr: false },
);

import type { SurveyScreenData } from "@/lib/cms-types";

export function SurveyScreen({ data }: { data: SurveyScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner two-column-grid">
        <div className="content-column">
          <SurfaceCard title="KPI cards: SKM, IPAK, SPKP">
            <StatGrid items={data.kpis} />
          </SurfaceCard>
          <SurfaceCard title="Grafik tren survei">
            <CaseStatisticsChart data={data.chartPoints} color="#15743b" />
          </SurfaceCard>
          <SurfaceCard title="Rincian indikator dan nilai">
            <MetaList items={data.details} />
          </SurfaceCard>
        </div>
        <aside className="sidebar-column">
          <SidebarStack
            title="Interpretasi hasil"
            items={[
              { title: "Mayoritas responden menilai layanan sangat baik." },
              { title: "Akurasi informasi dan kecepatan layanan jadi indikator tertinggi." },
            ]}
          />
        </aside>
      </section>
    </div>
  );
}
