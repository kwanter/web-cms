"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";

import type { MaklumatAsset } from "@/lib/cms-types";

function MaklumatDialog({
  active,
  titleId,
  onClose,
}: {
  active: MaklumatAsset | null;
  titleId: string;
  onClose: () => void;
}) {
  if (!active?.image) return null;

  const image = active.image;

  return (
    <div
      className="maklumat-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div className="maklumat-lightbox-panel" onClick={(event) => event.stopPropagation()}>
        <header className="maklumat-lightbox-header">
          <div>
            <p>{active.badge}</p>
            <h2 id={titleId}>{active.title}</h2>
          </div>
          <button
            type="button"
            className="maklumat-lightbox-close"
            onClick={onClose}
            aria-label="Tutup tampilan dokumen"
          >
            Tutup
          </button>
        </header>
        <div className="maklumat-lightbox-frame">
          <Image src={image} alt={active.title} fill sizes="100vw" priority />
        </div>
        {active.href ? (
          <a className="maklumat-lightbox-open" href={active.href} target="_blank" rel="noopener noreferrer">
            Buka dokumen di tab baru
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function MaklumatLightbox({ assets }: { assets: MaklumatAsset[] }) {
  // Remember which document is open, not the object: a snapshot kept showing
  // the old image and title after the CMS payload changed underneath it.
  // `id` is the document's real identity ("publik" | "informasi").
  const [activeId, setActiveId] = useState<MaklumatAsset["id"] | null>(null);
  const active = activeId === null ? null : (assets.find((asset) => asset.id === activeId) ?? null);
  const titleId = useId();

  useEffect(() => {
    if (!active) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveId(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [active]);

  return (
    <>
      <div className="maklumat-document-grid">
        {assets.map((asset) => {
          const image = asset.image;

          return (
            <article key={asset.id} className={`maklumat-document-card ${asset.isConfigured ? "" : "maklumat-document-card--empty"}`}>
              <div className="maklumat-document-card__preview" aria-hidden={!asset.isConfigured}>
                {image ? (
                  <Image src={image} alt={asset.title} fill sizes="(max-width: 900px) 100vw, 50vw" />
                ) : (
                  <div className="maklumat-document-card__placeholder">
                    <span className="maklumat-document-card__monogram">PN</span>
                    <strong>Dokumen belum tersedia</strong>
                    <small>Menunggu unggahan CMS</small>
                  </div>
                )}
              </div>

              <div className="maklumat-document-card__body">
                <span className="maklumat-document-card__badge">{asset.badge}</span>
                <h3>{asset.title}</h3>
                <p>{asset.description}</p>
                <div className="maklumat-document-card__actions">
                  {asset.isConfigured && image ? (
                    <>
                      <button
                        type="button"
                        className="maklumat-document-card__button"
                        onClick={() => setActiveId(asset.id)}
                      >
                        Perbesar
                      </button>
                      {asset.href ? (
                        <a className="maklumat-document-card__link" href={asset.href} target="_blank" rel="noopener noreferrer">
                          Buka dokumen
                        </a>
                      ) : null}
                    </>
                  ) : (
                    <span className="maklumat-document-card__waiting">Menunggu unggahan CMS</span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <MaklumatDialog active={active} titleId={titleId} onClose={() => setActiveId(null)} />
    </>
  );
}
