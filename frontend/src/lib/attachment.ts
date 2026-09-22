/**
 * Attachment block helpers: parse `div.wp-attachment` content blocks and
 * upgrade them for published rendering (pdf.js viewer placeholder for PDFs,
 * download card for other documents). See
 * spec-feature-editor-attachment-embed.md and docs/adr/0006.
 */

import { getBrowserBackendOrigin } from "@/lib/api-config";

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

const LOCAL_ATTACHMENT_PATH = /^\/storage\/attachments\/[A-Za-z0-9._-]+$/;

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

  return `<div class="wp-attachment" data-pdf-embed="1"${sizeAttr}${mimeAttr} data-file-name="${safeName}"><a href="${escapeHtml(url)}">${safeName}</a></div>`;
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
    isPdf: mimeType === "application/pdf" || pathname.toLowerCase().endsWith(".pdf"),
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
 * rendering: a pdf.js viewer placeholder + download link for PDFs, a download
 * card for other documents. Idempotent — upgraded blocks no longer match
 * `div.wp-attachment > a[href]`.
 */
export function upgradeAttachmentBlocks(container: HTMLElement): void {
  const blocks = Array.from(container.querySelectorAll<HTMLElement>("div.wp-attachment"));
  for (const block of blocks) {
    if (block.querySelector(".wp-attachment-viewer, .wp-attachment-card")) continue;

    const attachment = parseAttachmentBlock(block);
    if (!attachment) continue;

    const download = document.createElement("a");
    download.className = "wp-attachment-download";
    download.setAttribute("download", attachment.name);
    download.textContent = `Unduh ${attachment.name}`;

    if (attachment.isPdf) {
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

/**
 * Render every `.wp-attachment-viewer` placeholder with pdf.js (lazy import —
 * pages without attachments never load the library). Failures degrade to a
 * fallback message; the download link always stays functional.
 */
export async function renderPdfViewers(container: HTMLElement): Promise<void> {
  const placeholders = Array.from(container.querySelectorAll<HTMLElement>(".wp-attachment-viewer"));
  if (placeholders.length === 0) return;

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  for (const placeholder of placeholders) {
    const src = placeholder.dataset.src;
    const name = placeholder.dataset.name ?? "berkas";
    if (!src) continue;
    if (placeholder.dataset.pdfRenderState) continue;

    placeholder.dataset.pdfRenderState = "loading";

    try {
      const doc = await pdfjs.getDocument({ url: src }).promise;
      placeholder.innerHTML = "";

      for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
        const page = await doc.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.className = "wp-attachment-viewer__page";
        placeholder.append(canvas);
        await page.render({ canvas, viewport }).promise;
      }
      placeholder.dataset.pdfRenderState = "rendered";
    } catch {
      placeholder.textContent = `PDF tidak dapat ditampilkan. Gunakan tombol "Unduh ${name}" di bawah.`;
      placeholder.dataset.pdfRenderState = "failed";
    }
  }
}
