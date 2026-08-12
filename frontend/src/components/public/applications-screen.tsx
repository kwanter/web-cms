"use client";

import { LinkList, ScreenIntro, SurfaceCard } from "@/components/public/shared";

import type { ApplicationsScreenData } from "@/lib/cms-types";

export function ApplicationsScreen({ data }: { data: ApplicationsScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <SurfaceCard title="Direktori aplikasi">
          <LinkList items={data.items} variant="grid" />
        </SurfaceCard>
      </section>
    </div>
  );
}
