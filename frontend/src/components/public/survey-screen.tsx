"use client";

import { CaseStatisticsChart } from "@/components/case-statistics-chart";
import { MetaList, ScreenIntro, SidebarStack, StatGrid, SurfaceCard } from "@/components/public/shared";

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
          <SurfaceCard title="KPI cards: SKM, IPK, SPKP">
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
