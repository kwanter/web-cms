"use client";

import { MaklumatLightbox } from "@/components/maklumat-lightbox";
import { ScreenIntro, SurfaceCard } from "@/components/public/shared";

import type { MaklumatScreenData } from "@/lib/cms-types";

export function MaklumatScreen({ data }: { data: MaklumatScreenData }) {
  return (
    <div className="page-stack maklumat-page">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
      />
      <section className="shell-inner maklumat-page__section">
        <SurfaceCard title="Dokumen Maklumat Resmi">
          <MaklumatLightbox assets={data.assets} />
        </SurfaceCard>
      </section>
    </div>
  );
}
