"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

import { MetaList, ScreenIntro } from "@/components/public/shared";
import { usePdfAttachmentViewers } from "@/components/public/use-pdf-attachment-viewers";
import { ReadingProgress } from "@/components/reading-progress";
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
  usePdfAttachmentViewers(articleRef, data.bodyHtml, data.pdfViewerEnabled, previewProof);

  const isKetuaPage = data.variant === "ketua";
  const ketuaProfile = isKetuaPage ? (data.ketuaProfile ?? null) : null;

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
              {ketuaProfile?.image ? (
                <div className="ketua-page__photo">
                  <Image
                    src={ketuaProfile.image}
                    alt={ketuaProfile.name}
                    fill
                    sizes="(max-width: 899px) 100vw, 190px"
                  />
                </div>
              ) : (
                <div className="ketua-page__placeholder" aria-hidden="true">
                  <span>
                    <strong>PN</strong>
                    <small>Tanah Grogot</small>
                  </span>
                </div>
              )}
              <div className="ketua-page__profile-copy">
                <p className="ketua-page__eyebrow">Sambutan Pimpinan</p>
                <h2>{ketuaProfile?.name ?? "Ketua Pengadilan Negeri Tanah Grogot"}</h2>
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
