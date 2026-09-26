"use client";

import { useEffect } from "react";

import { renderPdfViewers, upgradeAttachmentBlocks } from "@/lib/attachment";
import { upgradeTabsBlocks } from "@/lib/tabs-block";

import type { PdfPreviewProof } from "@/lib/attachment";
import type { RefObject } from "react";

/**
 * Attachment blocks: semantic link markup -> viewer placeholder + pdf.js
 * render. Runs after every content change; no-op without attachments.
 *
 * `pdfViewerEnabled` is the document-level PDF Viewer Toggle (spec
 * spec-feature-pdf-viewer-toggle §3.1): blocks resolve their presentation
 * against it unless a `data-pdf-embed` override says otherwise.
 *
 * Shared by the post and static-page surfaces so their viewer lifecycle
 * cannot drift apart (T15 review: duplicated upgrade/render effects).
 */
export function usePdfAttachmentViewers(
  articleRef: RefObject<HTMLElement | null>,
  bodyHtml: string,
  pdfViewerEnabled: boolean,
  previewProof?: PdfPreviewProof,
): void {
  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;
    upgradeAttachmentBlocks(el, { pdfViewerEnabled, previewProof });
    upgradeTabsBlocks(el);
    void renderPdfViewers(el);
  }, [articleRef, bodyHtml, pdfViewerEnabled, previewProof]);
}
