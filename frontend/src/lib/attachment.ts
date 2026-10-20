/**
 * Attachment block helpers: parse `div.wp-attachment` content blocks and
 * upgrade them for published rendering (pdf.js viewer placeholder for PDFs,
 * download card for other documents). See
 * spec-feature-editor-attachment-embed.md and docs/adr/0006.
 */

import { getBrowserBackendOrigin, getPublicMediaOrigin } from "@/lib/api-config";
import { ATTACHMENT_PROXY_STORAGE_PATH_PATTERN } from "@/lib/attachment-proxy-allowlist";

export type WpAttachment = {
  url: string;
  name: string;
  size?: number;
  mimeType?: string;
  isPdf: boolean;
};

export type PdfPreviewProof = {
  kind: "posts" | "pages";
  id: string;
  expires: string;
  signature: string;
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

/**
 * Origins whose absolute storage URLs the same-origin proxy is allowed to
 * serve:
 *
 *  - the PUBLIC media origin (`NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL`) — public
 *    attachments are published there and must be proxied so pdf.js range
 *    reads stay same-origin;
 *  - the CMS/admin API origin (`NEXT_PUBLIC_BACKEND_API_BASE_URL`) — CMS
 *    previews point at the admin API's storage.
 *
 * Any other absolute origin is left untouched: the proxy is same-origin by
 * construction and must never become an open relay.
 */
function approvedAttachmentOrigins(): string[] {
  const origins = new Set<string>();
  try {
    origins.add(getPublicMediaOrigin());
  } catch {
    // A misconfigured public media base must not widen the allowlist.
  }
  try {
    origins.add(getBrowserBackendOrigin());
  } catch {
    // A misconfigured admin API base must not widen the allowlist.
  }
  return [...origins];
}

/** Map a storage attachment URL to the same-origin proxy URL (ADR-0006). */
export function attachmentProxyUrl(
  url: string,
  previewProof?: PdfPreviewProof,
  isPdf = false,
): string {
  try {
    const parsed = new URL(url, "http://localhost");
    if (parsed.search || parsed.hash || !LOCAL_ATTACHMENT_PATH.test(parsed.pathname)) return url;

    const isAbsolute = /^[a-z][a-z\d+.-]*:\/\//i.test(url) || url.startsWith("//");
    if (isAbsolute && !approvedAttachmentOrigins().includes(parsed.origin)) return url;

    const proxyUrl = `/api/attachment/${parsed.pathname.slice("/storage/".length)}`;
    if (!previewProof) {
      return isPdf && !/\.pdf$/i.test(parsed.pathname) ? `${proxyUrl}?pdf=1` : proxyUrl;
    }

    const proofQuery = new URLSearchParams();
    proofQuery.set("kind", previewProof.kind);
    proofQuery.set("id", previewProof.id);
    proofQuery.set("expires", previewProof.expires);
    proofQuery.set("signature", previewProof.signature);
    return `${proxyUrl}?${proofQuery.toString()}`;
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
export function upgradeAttachmentBlocks(
  container: HTMLElement,
  options?: { pdfViewerEnabled?: boolean; previewProof?: PdfPreviewProof },
): void {
  const pdfViewerEnabled = options?.pdfViewerEnabled ?? true;
  const previewProof = options?.previewProof;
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
      viewer.dataset.src = attachmentProxyUrl(attachment.url, previewProof, attachment.isPdf);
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
      media.addEventListener("error", () => showMediaFallback(mediaWrap, attachment.name));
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
    // A PDF forced to the card presentation keeps the exact URL the viewer
    // branch would use (spec §3.1 SEC-001: same resolved download target),
    // including the preview proof and the extensionless `?pdf=1` hint.
    // Non-PDF assets never carry the proof (master contract preserved).
    download.href = attachmentProxyUrl(
      attachment.url,
      attachment.isPdf ? previewProof : undefined,
      attachment.isPdf,
    );
    card.append(label, download);
    block.append(card);
  }
}

function showPdfFallback(placeholder: HTMLElement, name: string): void {
  placeholder.textContent = `PDF tidak dapat ditampilkan. Tidak ada halaman yang berhasil ditampilkan. Tautan unduh untuk ${name} tersedia di bawah.`;
  placeholder.setAttribute("role", "status");
  placeholder.setAttribute("aria-live", "polite");
  placeholder.dataset.pdfRenderState = "failed";
}

function showMediaFallback(placeholder: HTMLElement, name: string): void {
  placeholder.textContent = `Media tidak dapat diputar. Tautan unduh untuk ${name} tersedia di bawah.`;
  placeholder.setAttribute("role", "status");
  placeholder.setAttribute("aria-live", "polite");
  placeholder.dataset.mediaPlaybackState = "failed";
}

let pdfViewerTouchListenerInstalled = false;

function installPdfViewerTouchReveal(): void {
  if (pdfViewerTouchListenerInstalled) return;

  document.addEventListener("pointerdown", (event: PointerEvent) => {
    if (event.pointerType !== "touch" || !(event.target instanceof Element)) return;

    const activeViewer = event.target.closest<HTMLElement>(".wp-attachment-viewer");
    for (const revealedViewer of document.querySelectorAll<HTMLElement>(
      ".wp-attachment-viewer__overlay.is-revealed",
    )) {
      if (revealedViewer.closest(".wp-attachment-viewer") !== activeViewer) {
        revealedViewer.classList.remove("is-revealed");
      }
    }

    if (!activeViewer) return;
    const overlay = activeViewer.querySelector<HTMLElement>(".wp-attachment-viewer__overlay");
    if (overlay?.classList.contains("is-revealed")) return;

    overlay?.classList.add("is-revealed");
  });

  pdfViewerTouchListenerInstalled = true;
}

/**
 * Render every `.wp-attachment-viewer` placeholder with pdf.js (lazy import —
 * pages without attachments never load the library). Each viewer shows one
 * page at a time with Previous/Next controls and a current/total indicator;
 * navigation is locked while a page renders and at page boundaries. Failures
 * degrade to a fallback message; the download link always stays functional.
 */
/**
 * In-memory PDF byte sources for the shared viewer (T09 editor chip).
 *
 * CSP `connect-src` never allows `blob:` (dev and production), so the editor
 * cannot hand pdf.js an object URL. Instead the editor registers the fetched
 * bytes for one placeholder; the entry dies with the element.
 */
const pdfViewerByteSources = new WeakMap<HTMLElement, Uint8Array>();

/** Register in-memory PDF bytes for one `.wp-attachment-viewer` placeholder. */
export function setPdfViewerBytes(placeholder: HTMLElement, bytes: Uint8Array): void {
  pdfViewerByteSources.set(placeholder, bytes);
}

export async function renderPdfViewers(container: HTMLElement): Promise<void> {
  const placeholders = Array.from(container.querySelectorAll<HTMLElement>(".wp-attachment-viewer"));
  if (placeholders.length === 0) return;

  installPdfViewerTouchReveal();

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";

  for (const placeholder of placeholders) {
    const src = placeholder.dataset.src;
    const bytes = pdfViewerByteSources.get(placeholder);
    const name = placeholder.dataset.name ?? "berkas";
    if (!src && !bytes) continue;
    if (placeholder.dataset.pdfRenderState) continue;

    placeholder.dataset.pdfRenderState = "loading";

    try {
      const doc = await (bytes
        ? pdfjs.getDocument({ data: bytes })
        : pdfjs.getDocument({ url: src as string })
      ).promise;
      const total = doc.numPages;
      if (!Number.isFinite(total) || total < 1) {
        showPdfFallback(placeholder, name);
        continue;
      }

      placeholder.innerHTML = "";

      const stage = document.createElement("div");
      stage.className = "wp-attachment-viewer__stage";

      const pageWrap = document.createElement("div");
      pageWrap.className = "wp-attachment-viewer__pages";
      pageWrap.setAttribute("aria-busy", "true");

      const overlay = document.createElement("div");
      overlay.className = "wp-attachment-viewer__overlay";
      overlay.setAttribute("aria-hidden", "true");

      const createNavigationButton = (
        direction: "previous" | "next",
        label: string,
      ): HTMLButtonElement => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `wp-attachment-viewer__${direction === "previous" ? "prev" : "next"}`;
        button.dataset.pageDirection = direction;
        button.textContent = label;
        button.setAttribute(
          "aria-label",
          `Halaman ${direction === "previous" ? "sebelumnya" : "berikutnya"} dari ${name}`,
        );
        return button;
      };

      const overlayPrev = createNavigationButton("previous", "Sebelumnya");
      overlayPrev.tabIndex = -1;
      const overlayStatus = document.createElement("span");
      overlayStatus.className = "wp-attachment-viewer__overlay-status";
      overlayStatus.setAttribute("aria-hidden", "true");
      const overlayNext = createNavigationButton("next", "Berikutnya");
      overlayNext.tabIndex = -1;
      overlay.append(overlayPrev, overlayStatus, overlayNext);

      const controls = document.createElement("div");
      controls.className = "wp-attachment-viewer__controls";

      const prev = createNavigationButton("previous", "Sebelumnya");

      const status = document.createElement("span");
      status.className = "wp-attachment-viewer__status";
      status.setAttribute("role", "status");

      const next = createNavigationButton("next", "Berikutnya");

      const announcement = document.createElement("span");
      announcement.className = "wp-attachment-viewer__announcement";
      announcement.setAttribute("role", "status");
      announcement.setAttribute("aria-live", "polite");
      announcement.setAttribute("aria-atomic", "true");

      controls.append(prev, status, next, announcement);
      stage.append(pageWrap, overlay);
      placeholder.append(stage, controls);

      let current = 0;
      let pending = false;

      const syncControls = (): void => {
        const previousUnavailable = pending || current <= 1;
        const nextUnavailable = pending || current === 0 || current >= total;
        for (const previousButton of [prev, overlayPrev]) {
          previousButton.setAttribute("aria-disabled", String(previousUnavailable));
        }
        for (const nextButton of [next, overlayNext]) {
          nextButton.setAttribute("aria-disabled", String(nextUnavailable));
        }
        status.textContent = current === 0 ? "Memuat PDF" : `Halaman ${current} dari ${total}`;
        overlayStatus.textContent = status.textContent;
      };

      const showPage = async (pageNumber: number): Promise<void> => {
        if (pending || pageNumber < 1 || pageNumber > total) return;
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
          await page.render({ canvas, viewport }).promise;
          pageWrap.replaceChildren(canvas);
          current = pageNumber;
          pageWrap.scrollTop = 0;
          announcement.textContent = "";
        } catch {
          if (current === 0) {
            showPdfFallback(placeholder, name);
          } else {
            announcement.textContent = `Halaman ${pageNumber} gagal ditampilkan. Tetap menampilkan halaman ${current} dari ${total}.`;
          }
        } finally {
          pending = false;
          pageWrap.setAttribute("aria-busy", "false");
          syncControls();
        }
      };

      const attachNavigation = (button: HTMLButtonElement, direction: "previous" | "next"): void => {
        button.addEventListener("click", () => {
          const pageNumber = current + (direction === "previous" ? -1 : 1);
          if (!pending && pageNumber >= 1 && pageNumber <= total) void showPage(pageNumber);
        });
      };

      for (const button of [prev, overlayPrev]) attachNavigation(button, "previous");
      for (const button of [next, overlayNext]) attachNavigation(button, "next");

      syncControls();

      await showPage(1);
      if (placeholder.dataset.pdfRenderState !== "failed") {
        placeholder.dataset.pdfRenderState = "rendered";
      }
    } catch {
      showPdfFallback(placeholder, name);
    }
  }
}
