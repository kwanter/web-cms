"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { MetaList, ScreenIntro } from "@/components/public/shared";
import { ReadingProgress } from "@/components/reading-progress";
import { renderPdfViewers, upgradeAttachmentBlocks } from "@/lib/attachment";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { PdfPreviewProof } from "@/lib/attachment";
import type { StaticPageScreenData } from "@/lib/cms-types";

export function StaticPageScreen({
  data,
  previewProof,
}: {
  data: StaticPageScreenData;
  previewProof?: PdfPreviewProof;
}) {
  const articleRef = useRef<HTMLElement>(null);
  const previewProofKey = previewProof
    ? `${previewProof.kind}:${previewProof.id}:${previewProof.expires}:${previewProof.signature}`
    : undefined;

  // Attachment blocks: semantic link markup -> viewer placeholder + pdf.js
  // render. Runs after every content change; no-op without attachments.
  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;
    upgradeAttachmentBlocks(el, previewProof);
    void renderPdfViewers(el);
  }, [data.bodyHtml, previewProof]);

  const isKetuaPage = data.variant === "ketua";

  return (
    <div className="page-stack">
      <ReadingProgress />
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner">
        <div className={isKetuaPage ? "content-column ketua-page" : "content-column"}>
          {isKetuaPage ? (
            <section className="ketua-page__profile" aria-label="Informasi Ketua Pengadilan">
              <div className="ketua-page__placeholder" aria-hidden="true">
                <span>
                  <strong>PN</strong>
                  <small>Tanah Grogot</small>
                </span>
              </div>
              <div className="ketua-page__profile-copy">
                <p className="ketua-page__eyebrow">Sambutan Pimpinan</p>
                <h2>Ketua Pengadilan Negeri Tanah Grogot</h2>
              </div>
            </section>
          ) : null}

          <MetaList items={data.metaItems} />
          <article
            key={previewProofKey}
            ref={articleRef}
            className={
              isKetuaPage ? "article-body ketua-page__article" : "article-body article-body--wide"
            }
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.bodyHtml) }}
          />

          {isKetuaPage ? (
            <div className="ketua-page__actions">
              <Link href="/" className="button button--primary">
                Kembali ke Beranda
              </Link>
              <Link href="/hubungi-kami" className="button button--ghost">
                Hubungi Kami
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
