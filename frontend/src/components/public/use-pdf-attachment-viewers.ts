"use client";

import { useEffect } from "react";

import { renderPdfViewers, upgradeAttachmentBlocks } from "@/lib/attachment";

import type { PdfPreviewProof } from "@/lib/attachment";
import type { RefObject } from "react";

/**
 * Attachment blocks: semantic link markup -> viewer placeholder + pdf.js
 * render. Runs after every content change; no-op without attachments.
 *
 * Shared by the post and static-page surfaces so their viewer lifecycle
 * cannot drift apart (T15 review: duplicated upgrade/render effects).
 */
export function usePdfAttachmentViewers(
  articleRef: RefObject<HTMLElement | null>,
  bodyHtml: string,
  previewProof?: PdfPreviewProof,
): void {
  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;
    upgradeAttachmentBlocks(el, previewProof);
    void renderPdfViewers(el);
  }, [articleRef, bodyHtml, previewProof]);
}
