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

    const selector = "pre, .article-table-scroll";
    const blocks = el.querySelectorAll<HTMLElement>(selector);
    if (!blocks.length) return;

    const updateFocus = (block: HTMLElement) => {
      const scrollable = block.scrollWidth > block.clientWidth;
      if (scrollable === (block.tabIndex === 0)) return;
      if (scrollable) {
        const caption = block.querySelector(":scope > table > caption");
        block.tabIndex = 0;
        block.setAttribute("role", "group");
        block.setAttribute("aria-label", caption?.textContent?.trim() ||
          (block.tagName === "PRE" ? "Teks terformat" : "Tabel"));
      } else {
        block.removeAttribute("tabindex");
        block.removeAttribute("role");
        block.removeAttribute("aria-label");
      }
    };
    const refresh = () => blocks.forEach(updateFocus);
    const onLoad = ({ target }: Event) => {
      if (!(target instanceof Element)) return;
      const block = target.closest<HTMLElement>(selector);
      if (block && el.contains(block)) updateFocus(block);
    };
    refresh();
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        const block = target.closest<HTMLElement>(selector);
        if (block) updateFocus(block);
      }
    });
    blocks.forEach((block) => observer.observe(block));
    el.querySelectorAll(".article-table-scroll > table").forEach((table) => observer.observe(table));
    document.fonts?.addEventListener("loadingdone", refresh);
    el.addEventListener("load", onLoad, true);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", refresh);
      el.removeEventListener("load", onLoad, true);
    };
  }, [articleRef, bodyHtml, pdfViewerEnabled, previewProof]);
}
