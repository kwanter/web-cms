"use client";

import { GalleryViewer } from "@/components/gallery-viewer";
import { ScreenIntro } from "@/components/public/shared";

import type { GalleryScreenData } from "@/lib/cms-types";

export function GalleryScreen({ data }: { data: GalleryScreenData }) {
  return (
    <div className="page-stack">
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />
      <section className="shell-inner">
        <GalleryViewer items={data.items} />
      </section>
    </div>
  );
}
