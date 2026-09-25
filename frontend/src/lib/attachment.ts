/**
 * Attachment block helpers: parse `div.wp-attachment` content blocks and
 * upgrade them for published rendering (pdf.js viewer placeholder for PDFs,
 * download card for other documents). See
 * spec-feature-editor-attachment-embed.md and docs/adr/0006.
 */

import { getBrowserBackendOrigin } from "@/lib/api-config";
import { ATTACHMENT_PROXY_STORAGE_PATH_PATTERN } from "@/lib/attachment-proxy-allowlist";

export type WpAttachment = {
  url: string;
  name: string;
  size?: number;
  mimeType?: string;
  isPdf: boolean;
};

export type WpAttachmentInsertValue = {
  url: string;
  name: string;
  size?: number;
  mime_type?: string;
};

export type PdfPresentation = "viewer" | "card";

/**
 * Resolve how a published PDF attachment block presents (spec
 * spec-feature-pdf-viewer-toggle §3.2 REQ-004): the stored tri-state
 * `data-pdf-embed` attribute wins ("1" viewer, "0" download card); absence —
 * and any unexpected value — inherits the document-level toggle.
 */
export function resolvePdfPresentation(attr: string | null, pdfViewerEnabled: boolean): PdfPresentation {
  if (attr === "0") return "card";
  if (attr === "1") return "viewer";
  return pdfViewerEnabled ? "viewer" : "card";
}

export function isPdfAttachment({ mimeType, name }: { mimeType?: unknown; name?: unknown }): boolean {
  return mimeType === "application/pdf" || (typeof name === "string" && name.toLowerCase().endsWith(".pdf"));
}

export function pdfEmbedToOverride(value: unknown): "inherit" | "viewer" | "card" {
  if (value === "0") return "card";
  if (value === "1") return "viewer";
  return "inherit";
}

const LOCAL_ATTACHMENT_PATH = ATTACHMENT_PROXY_STORAGE_PATH_PATTERN;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Serialize an inserted attachment into the contentHtml block markup. */
export function attachmentHtml({ url, name, size, mime_type }: WpAttachmentInsertValue): string {
  const safeName = escapeHtml(name || url.split("/").pop() || "berkas");
  const sizeAttr = typeof size === "number" && Number.isFinite(size) ? ` data-file-size="${size}"` : "";
  const mimeAttr = mime_type ? ` data-file-mime="${escapeHtml(mime_type)}"` : "";
  // spec-feature-pdf-viewer-toggle §3.2 REQ-005: stored markup carries no
  // data-pdf-embed marker — presentation resolves at render time from the
  // attribute override and the document-level toggle (supersedes CON-002).
  return `<div class="wp-attachment"${sizeAttr}${mimeAttr} data-file-name="${safeName}"><a href="${escapeHtml(url)}">${safeName}</a></div>`;
}

/** Extract the attachment reference from a `div.wp-attachment` block. */
export function parseAttachmentBlock(block: HTMLElement): WpAttachment | null {
  const link = block.querySelector("a[href]");
  if (!link) return null;

  const url = link.getAttribute("href") ?? "";
  if (!url) return null;

  const linkName = (link.textContent ?? "").trim();
  const urlName = url.split("/").pop() ?? "";
  const name = linkName || urlName;
  if (!name) return null;

  const mimeType = block.getAttribute("data-file-mime") ?? undefined;
  const rawSize = block.getAttribute("data-file-size");
  const size = rawSize === null ? undefined : Number(rawSize);
  const pathname = (() => {
    try {
      return new URL(url, "http://localhost").pathname;
    } catch {
      return url;
    }
  })();

  return {
    url,
    name,
    size: Number.isFinite(size) ? size : undefined,
    mimeType,
    isPdf: isPdfAttachment({ mimeType, name: pathname }),
  };
}

/** Map a storage attachment URL to the same-origin proxy URL (ADR-0006). */
export function attachmentProxyUrl(url: string): string {
  try {
    const parsed = new URL(url, "http://localhost");
    if (parsed.search || parsed.hash || !LOCAL_ATTACHMENT_PATH.test(parsed.pathname)) return url;

    const isAbsolute = /^[a-z][a-z\d+.-]*:\/\//i.test(url) || url.startsWith("//");
    if (isAbsolute && parsed.origin !== getBrowserBackendOrigin()) return url;

    return `/api/attachment/${parsed.pathname.slice("/storage/".length)}`;
  } catch {
    return url;
  }
}

export function formatAttachmentSize(size?: number): string | null {
  if (size === undefined || !Number.isFinite(size) || size < 0) return null;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function appendAttachmentMeta(parent: HTMLElement, attachment: WpAttachment, className: string): void {
  const icon = document.createElement("span");
  icon.className = `${className}__icon`;
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "📄";
  parent.append(icon);

  const size = formatAttachmentSize(attachment.size);
  if (size) {
    const sizeLabel = document.createElement("span");
    sizeLabel.className = `${className}__size`;
    sizeLabel.textContent = size;
    parent.append(sizeLabel);
  }
}

/**
 * Replace every `div.wp-attachment` in the container with its published
 * rendering: a pdf.js viewer placeholder + download link for PDFs that resolve
 * to the viewer presentation, a download card otherwise (other documents, and
 * PDFs when the document toggle or a `data-pdf-embed` override says so). See
 * spec-feature-pdf-viewer-toggle.md §3.2. Idempotent — upgraded blocks no
 * longer match `div.wp-attachment > a[href]`.
 */
export function upgradeAttachmentBlocks(container: HTMLElement, options?: { pdfViewerEnabled?: boolean }): void {
  const pdfViewerEnabled = options?.pdfViewerEnabled ?? true;
  const blocks = Array.from(container.querySelectorAll<HTMLElement>("div.wp-attachment"));
  for (const block of blocks) {
    if (block.querySelector(".wp-attachment-viewer, .wp-attachment-card, .wp-attachment-media")) continue;

    const attachment = parseAttachmentBlock(block);
    if (!attachment) continue;

    const download = document.createElement("a");
    download.className = "wp-attachment-download";
    download.setAttribute("download", attachment.name);
    download.textContent = `Unduh ${attachment.name}`;

    if (
      attachment.isPdf &&
      resolvePdfPresentation(block.getAttribute("data-pdf-embed"), pdfViewerEnabled) === "viewer"
    ) {
      block.innerHTML = "";
      const viewer = document.createElement("div");
      viewer.className = "wp-attachment-viewer";
      viewer.dataset.src = attachmentProxyUrl(attachment.url);
      viewer.dataset.name = attachment.name;
      download.href = viewer.dataset.src;
      const meta = document.createElement("div");
      meta.className = "wp-attachment-viewer__meta";
      appendAttachmentMeta(meta, attachment, "wp-attachment-viewer");
      block.append(viewer, meta, download);
      continue;
    }

    const proxied = attachmentProxyUrl(attachment.url);
    const isVideo = attachment.mimeType?.startsWith("video/") ?? false;
    const isAudio = attachment.mimeType?.startsWith("audio/") ?? false;
    if ((isVideo || isAudio) && proxied !== attachment.url) {
      // ADR-0008: inline player for proxy-resolvable media; foreign-origin
      // URLs keep the download card (CSP has no media-src by design).
      block.innerHTML = "";
      const mediaWrap = document.createElement("div");
      mediaWrap.className = "wp-attachment-media";
      const media = document.createElement(isVideo ? "video" : "audio");
      media.className = "wp-attachment-media__player";
      media.controls = true;
      media.preload = "metadata";
      media.setAttribute("src", proxied);
      media.setAttribute("aria-label", attachment.name);
      media.addEventListener("error", () => showPdfFallback(mediaWrap, attachment.name));
      const meta = document.createElement("div");
      meta.className = "wp-attachment-viewer__meta";
      appendAttachmentMeta(meta, attachment, "wp-attachment-viewer");
      download.href = proxied;
      mediaWrap.append(media);
      block.append(mediaWrap, meta, download);
      continue;
    }

    block.innerHTML = "";
    const card = document.createElement("div");
    card.className = "wp-attachment-card";
    const label = document.createElement("span");
    label.className = "wp-attachment-card__name";
    label.textContent = attachment.name;
    appendAttachmentMeta(card, attachment, "wp-attachment-card");
    download.href = attachmentProxyUrl(attachment.url);
    card.append(label, download);
    block.append(card);
  }
}

function showPdfFallback(placeholder: HTMLElement, name: string): void {
  placeholder.textContent = `PDF tidak dapat ditampilkan. Gunakan tombol "Unduh ${name}" di bawah.`;
  placeholder.dataset.pdfRenderState = "failed";
}

/**
 * Render every `.wp-attachment-viewer` placeholder with pdf.js (lazy import —
 * pages without attachments never load the library). Each viewer shows one
 * page at a time with Previous/Next controls and a current/total indicator;
 * navigation is locked while a page renders and at page boundaries. Failures
 * degrade to a fallback message; the download link always stays functional.
 */
export async function renderPdfViewers(container: HTMLElement): Promise<void> {
  const placeholders = Array.from(container.querySelectorAll<HTMLElement>(".wp-attachment-viewer"));
  if (placeholders.length === 0) return;

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";

  for (const placeholder of placeholders) {
    const src = placeholder.dataset.src;
    const name = placeholder.dataset.name ?? "berkas";
    if (!src) continue;
    if (placeholder.dataset.pdfRenderState) continue;

    placeholder.dataset.pdfRenderState = "loading";

    try {
      const doc = await pdfjs.getDocument({ url: src }).promise;
      const total = doc.numPages;
      if (!Number.isFinite(total) || total < 1) {
        showPdfFallback(placeholder, name);
        continue;
      }

      placeholder.innerHTML = "";

      const pageWrap = document.createElement("div");
      pageWrap.className = "wp-attachment-viewer__pages";
      pageWrap.setAttribute("aria-busy", "true");

      const controls = document.createElement("div");
      controls.className = "wp-attachment-viewer__controls";

      const prev = document.createElement("button");
      prev.type = "button";
      prev.className = "wp-attachment-viewer__prev";
      prev.textContent = "Sebelumnya";
      prev.setAttribute("aria-label", `Halaman sebelumnya dari ${name}`);

      const status = document.createElement("span");
      status.className = "wp-attachment-viewer__status";
      status.setAttribute("role", "status");

      const next = document.createElement("button");
      next.type = "button";
      next.className = "wp-attachment-viewer__next";
      next.textContent = "Berikutnya";
      next.setAttribute("aria-label", `Halaman berikutnya dari ${name}`);

      controls.append(prev, status, next);
      placeholder.append(pageWrap, controls);

      let current = 1;
      let pending = false;

      const syncControls = (): void => {
        prev.disabled = pending || current <= 1;
        next.disabled = pending || current >= total;
        status.textContent = `Halaman ${current} dari ${total}`;
      };

      const showPage = async (pageNumber: number): Promise<void> => {
        if (pending) return;
        pending = true;
        syncControls();
        pageWrap.setAttribute("aria-busy", "true");
        try {
          const page = await doc.getPage(pageNumber);
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = "wp-attachment-viewer__page";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `Halaman ${pageNumber} dari ${total} ${name}`);
          pageWrap.innerHTML = "";
          pageWrap.append(canvas);
          await page.render({ canvas, viewport }).promise;
          current = pageNumber;
        } catch {
          showPdfFallback(placeholder, name);
          return;
        } finally {
          pending = false;
        }
        pageWrap.setAttribute("aria-busy", "false");
        syncControls();
      };

      prev.addEventListener("click", () => {
        if (current > 1) void showPage(current - 1);
      });
      next.addEventListener("click", () => {
        if (current < total) void showPage(current + 1);
      });

      await showPage(1);
      if (placeholder.dataset.pdfRenderState !== "failed") {
        placeholder.dataset.pdfRenderState = "rendered";
      }
    } catch {
      showPdfFallback(placeholder, name);
    }
  }
}
