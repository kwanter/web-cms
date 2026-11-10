"use client";

import { FileText, Play } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

import { SurveySidebarWidget } from "@/components/public/home-widgets";
import { LanguageTranslator } from "@/components/public/language-translator";
import { PublicBanner, ServiceGrid } from "@/components/public/public-frame";
import { LinkList, MetaList, ScreenIntro, SurfaceCard } from "@/components/public/shared";
import {
  OfficialLinksWidget,
  ServiceHoursWidget,
  SidebarSearchForm,
  SocialLinksWidget,
  VisitorStatsWidget,
} from "@/components/public/supporting";
import { usePdfAttachmentViewers } from "@/components/public/use-pdf-attachment-viewers";
import { ReadingProgress } from "@/components/reading-progress";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { isEmbedHost } from "@/lib/cms-mappers/shared";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { PdfPreviewProof } from "@/lib/attachment";
import type { MediaGalleryItem, PostDetailScreenData, QuickLink } from "@/lib/cms-types";
import type { DetailSupporting } from "@/lib/public-supporting";

type OpenableMedia = Extract<MediaGalleryItem, { type: "video_upload" | "video_embed" | "pdf_viewer" }>;

/** Stable identity for one playable item across payload refreshes. */
function mediaKey(item: OpenableMedia): string {
  return item.type === "video_embed"
    ? `video_embed|${item.embedUrl}`
    : `${item.type}|${item.src}`;
}

function toDialogMedia(item: OpenableMedia): { type: 'video' | 'pdf'; src: string; title?: string } {
  switch (item.type) {
    case "video_embed":
      return { type: 'video', src: item.embedUrl };
    case "video_upload":
      return { type: 'video', src: item.src };
    case "pdf_viewer":
      return { type: 'pdf', src: item.src, title: item.title };
  }
}

function MediaGallery({ items }: { items: MediaGalleryItem[] }) {
  // Remember which item is open, not a copy of it: the old copy kept rendering
  // a source the page no longer had. The dialog payload is derived, so an item
  // that leaves the payload closes the dialog and a replaced source is shown
  // as it is now.
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const activeMedia = (() => {
    if (activeKey === null) return null;
    const item = items.find(
      (candidate): candidate is OpenableMedia =>
        candidate.type !== "image" && mediaKey(candidate) === activeKey,
    );

    return item ? toDialogMedia(item) : null;
  })();

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item, i) => {
          if (item.type === "video_embed") {
            return (
              <button
                key={`media-${i}`}
                type="button"
                onClick={() => setActiveKey(mediaKey(item))}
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
                onClick={() => setActiveKey(mediaKey(item))}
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
                onClick={() => setActiveKey(mediaKey(item))}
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

      <Dialog open={activeMedia !== null} onOpenChange={(open) => { if (!open) setActiveKey(null); }}>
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

/**
 * Local view props carrying the shared public frame (SK-127) from the page
 * factory. Intentionally defined here — not in `cms-types.ts` — so the API
 * wire contracts stay untouched; values come from the homepage payload the
 * detail page already fetches.
 */
export type DetailPublicFrame = {
  bannerImage: string;
  services: QuickLink[];
  /** SK-127 supporting sidebar payload (view-only, homepage-sourced). */
  supporting?: DetailSupporting;
};

export function NewsDetailScreen({
  data,
  previewProof,
  frame,
}: {
  data: PostDetailScreenData;
  previewProof?: PdfPreviewProof;
  frame?: DetailPublicFrame;
}) {
  const articleRef = useRef<HTMLElement>(null);
  const previewProofKey = previewProof
    ? `${previewProof.kind}:${previewProof.id}:${previewProof.expires}:${previewProof.signature}`
    : undefined;

  // Attachment blocks: semantic link markup -> viewer placeholder + pdf.js
  // render. Runs after every content change; no-op without attachments.
  usePdfAttachmentViewers(articleRef, data.bodyHtml, data.pdfViewerEnabled, previewProof);

  return (
    <div className="page-stack">
      <ReadingProgress />
      {frame ? (
        <>
          <PublicBanner image={frame.bannerImage} />
          <ServiceGrid services={frame.services} />
        </>
      ) : null}
      <ScreenIntro
        breadcrumb={data.breadcrumb}
        crumbs={data.crumbs}
        title={data.title}
        description={data.description}
      />

      <section className="shell-inner two-column-grid">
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
            <SurfaceCard title={`${data.categoryLabel} terkait`}>
              <LinkList items={data.relatedItems} />
            </SurfaceCard>
          ) : null}
        </div>

        {/* Reflows below the article below 1024px (SK-127): the sidebar is
            stacked, never hidden, so supporting info stays reachable on
            phones. Requires .two-column-grid on the section above. */}
        <aside className="sidebar-column">
          {frame ? (
            <>
              <LanguageTranslator />
              <SidebarSearchForm />
              <ServiceHoursWidget settings={frame.supporting?.settings} />
            </>
          ) : null}
          {data.sidebarLatestItems.length > 0 ? (
            <SurfaceCard title={`${data.categoryLabel} terbaru`} compact>
              <LinkList items={data.sidebarLatestItems} />
            </SurfaceCard>
          ) : null}
          {data.sidebarSurveyItems.length > 0 ? (
            <SurveySidebarWidget
              items={data.sidebarSurveyItems}
              formUrl={data.sidebarSurveyFormUrl}
            />
          ) : null}
          {frame ? (
            <>
              <OfficialLinksWidget links={frame.supporting?.officialLinks} />
              <SocialLinksWidget links={frame.supporting?.socialLinks} />
              <VisitorStatsWidget stats={frame.supporting?.visitorStats} />
            </>
          ) : null}
        </aside>
      </section>
    </div>
  );
}
