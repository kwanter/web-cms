"use client";

import { FileText, Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { SurveySidebarWidget } from "@/components/public/home-widgets";
import { LinkList, MetaList, ScreenIntro, SurfaceCard } from "@/components/public/shared";
import { ReadingProgress } from "@/components/reading-progress";
import { RssSidebarWidget } from "@/components/rss-sidebar-widget";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { renderPdfViewers, upgradeAttachmentBlocks } from "@/lib/attachment";
import { isEmbedHost } from "@/lib/cms-mappers/shared";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { PdfPreviewProof } from "@/lib/attachment";
import type { MediaGalleryItem, PostDetailScreenData } from "@/lib/cms-types";

function MediaGallery({ items }: { items: MediaGalleryItem[] }) {
  const [activeMedia, setActiveMedia] = useState<{ type: 'video' | 'pdf'; src: string; title?: string } | null>(null);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item, i) => {
          if (item.type === "video_embed") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveMedia({ type: 'video', src: item.embedUrl })}
                className="relative aspect-video overflow-hidden rounded-md bg-gray-900 flex items-center justify-center"
              >
                <Play className="h-8 w-8 text-white" />
                <span className="absolute bottom-1 left-1 text-xs text-white/80 truncate max-w-[90%]">{item.alt}</span>
              </button>
            );
          }

          if (item.type === "video_upload") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveMedia({ type: 'video', src: item.src })}
                className="relative aspect-video overflow-hidden rounded-md bg-gray-900 flex items-center justify-center"
              >
                <Play className="h-8 w-8 text-white" />
                <span className="absolute bottom-1 left-1 text-xs text-white/80 truncate max-w-[90%]">{item.alt}</span>
              </button>
            );
          }

          if (item.type === "pdf_viewer") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveMedia({ type: 'pdf', src: item.src, title: item.title })}
                className="relative aspect-video overflow-hidden rounded-md bg-red-50 flex items-center justify-center border border-red-200"
              >
                <FileText className="h-8 w-8 text-red-600" />
                <span className="absolute bottom-1 left-1 text-xs text-red-700 truncate max-w-[90%]">{item.alt}</span>
              </button>
            );
          }

          return (
            <div key={`media-${i}`} className="relative aspect-square overflow-hidden rounded-md">
              <Image src={item.src} alt={item.alt} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />
            </div>
          );
        })}
      </div>

      <Dialog open={activeMedia !== null} onOpenChange={(open) => { if (!open) setActiveMedia(null); }}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden">
          <DialogTitle className="sr-only">Penampil media</DialogTitle>
          {activeMedia && activeMedia.type === 'video' && (
            // Exact-host check (S7): only known embed providers render as an
            // iframe; uploaded media (relative or off-host URLs) falls back
            // to the native <video> element. No substring matching.
            isEmbedHost(activeMedia.src) ? (
              <iframe
                src={activeMedia.src}
                className="aspect-video w-full"
                allowFullScreen
              />
            ) : (
              <video
                src={activeMedia.src}
                controls
                autoPlay
                className="aspect-video w-full"
              />
            )
          )}
          {activeMedia && activeMedia.type === 'pdf' && (
            <iframe
              src={activeMedia.src}
              className="w-full h-[70vh] border-none"
              title={activeMedia.title || 'PDF viewer'}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function NewsDetailScreen({
  data,
  previewProof,
}: {
  data: PostDetailScreenData;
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

  return (
    <div className="page-stack">
      <ReadingProgress />
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        crumbs={data.crumbs}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner">
        <div className="content-column">
          <MetaList items={data.metaItems} />
          {data.heroImage !== null ? (
            <figure className="article-hero-image">
              <Image
                src={data.heroImage}
                alt={data.title}
                fill
                sizes="(max-width: 900px) 100vw, 66vw"
                priority
              />
            </figure>
          ) : null}
          <article
            key={previewProofKey}
            ref={articleRef}
            className="article-body"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.bodyHtml) }}
          />
          {data.mediaItems.length > 0 ? (
            <SurfaceCard title="Galeri media terkait">
              <MediaGallery items={data.mediaItems} />
            </SurfaceCard>
          ) : null}
          {data.relatedItems.length > 0 ? (
            <SurfaceCard title="Berita terkait">
              <LinkList items={data.relatedItems} />
            </SurfaceCard>
          ) : null}
        </div>

        {/* Desktop-only: .sidebar-column is display:none below 1024px on
            detail screens, so the article keeps full width on mobile. */}
        <aside className="sidebar-column">
          {data.sidebarLatestItems.length > 0 ? (
            <SurfaceCard title="Berita Terbaru" compact>
              <LinkList items={data.sidebarLatestItems} />
            </SurfaceCard>
          ) : null}
          <SurfaceCard title="Pengumuman MA & Badilum" compact>
            <RssSidebarWidget />
          </SurfaceCard>
          {data.sidebarSurveyItems.length > 0 ? (
            <SurveySidebarWidget
              items={data.sidebarSurveyItems}
              formUrl={data.sidebarSurveyFormUrl}
            />
          ) : null}
        </aside>
      </section>
    </div>
  );
}
