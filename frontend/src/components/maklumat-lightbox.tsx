"use client";

import Image from "next/image";
import { useState } from "react";

import type { MaklumatAsset } from "@/lib/cms-types";

export function MaklumatLightbox({ assets }: { assets: MaklumatAsset[] }) {
  const [active, setActive] = useState<MaklumatAsset | null>(null);

  return (
    <>
      <div className="viewer-grid viewer-grid--images">
        {assets.map((asset) => (
          <button
            key={asset.title}
            type="button"
            className="viewer-panel viewer-panel--button"
            onClick={() => setActive(asset)}
          >
            <div className="viewer-image">
              <Image src={asset.image} alt={asset.title} fill sizes="(max-width: 900px) 100vw, 50vw" />
            </div>
            <h3>{asset.title}</h3>
            <p>Klik untuk memperbesar dokumen resmi.</p>
          </button>
        ))}
      </div>

      {active ? (
        <div className="lightbox-backdrop" role="dialog" aria-modal="true">
          <button
            type="button"
            className="lightbox-close"
            onClick={() => setActive(null)}
          >
            Tutup
          </button>
          <div className="lightbox-frame">
            <Image src={active.image} alt={active.title} fill sizes="100vw" />
          </div>
        </div>
      ) : null}
    </>
  );
}
