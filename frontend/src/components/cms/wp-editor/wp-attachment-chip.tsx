"use client";

import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAsyncAction } from "@/hooks/use-async-action";
import { renderPdfViewers, setPdfViewerBytes } from "@/lib/attachment";
import { ATTACHMENT_PROXY_STORAGE_PATH_PATTERN } from "@/lib/attachment-proxy-allowlist";
import { downloadMediaFile, fetchMediaFileBytes, resolveAdminPdfFileId } from "@/lib/cms-admin-client";

import type { WpContentType } from "./wp-editor-types";
import type { NodeViewProps } from "@tiptap/core";
import type { RefObject } from "react";

export type WpAttachmentChipContext = { postId?: number; postType: WpContentType };

/**
 * PDF chip NodeView for an attachment Editor Block (T09).
 *
 * Expanding the chip fetches private bytes through the credentialed admin
 * transport and hands them to the shared pdf.js renderer in memory (never via
 * an object URL: CSP connect-src does not allow `blob:`).
 * The chip never dispatches editor transactions, so opening, navigating and
 * closing a PDF leaves the TipTap document and unsaved edits untouched.
 */
export function WpAttachmentChip({
  node,
  postContextRef,
}: NodeViewProps & { postContextRef: RefObject<WpAttachmentChipContext> }) {
  const [expanded, setExpanded] = useState(false);
  // One PDF fetch at a time; the failed state carries the message the status
  // line renders.
  const { state: fetchState, start: startFetch, succeed: succeedFetch, fail: failFetch } =
    useAsyncAction();
  const pending = fetchState.status === "pending";
  // Single error channel: the fetch and the renderer both report through it.
  const error = fetchState.status === "failed" ? fetchState.message : null;
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [mediaFileId, setMediaFileId] = useState<number | null>(null);
  const viewerHostRef = useRef<HTMLDivElement>(null);

  const attrs = node.attrs as {
    pdfEmbed?: string | null;
    fileName?: string | null;
    fileSize?: string | null;
    fileMime?: string | null;
  };

  const linkMark = node.firstChild?.marks.find((mark) => mark.type.name === "link");
  const href = typeof linkMark?.attrs.href === "string" ? linkMark.attrs.href : null;
  const storagePath = storagePathFromHref(href);
  const isPdfAttachment =
    storagePath !== null &&
    (attrs.fileMime === "application/pdf" || storagePath.toLowerCase().endsWith(".pdf"));
  const name = attrs.fileName?.trim() || storagePath?.split("/").pop() || "berkas";

  const collapse = useCallback(() => {
    setExpanded(false);
    setBytes(null);
    setMediaFileId(null);
  }, []);

  useEffect(() => {
    const host = viewerHostRef.current;
    if (!expanded || !bytes || !host) return;
    const placeholder = host.querySelector<HTMLElement>(".wp-attachment-viewer");
    if (!placeholder) return;
    // Hand the bytes over in memory: CSP connect-src forbids blob: fetches.
    setPdfViewerBytes(placeholder, bytes);
    renderPdfViewers(host).catch(() => {
      collapse();
      failFetch("PDF tidak dapat dimuat. Gunakan tombol unduh di bawah.");
    });
  }, [bytes, expanded, collapse, failFetch]);

  const expand = async () => {
    const context = postContextRef.current;
    if (!context?.postId || !storagePath) {
      failFetch("Simpan draf terlebih dahulu untuk melihat PDF.");
      return;
    }

    if (!startFetch()) return;
    try {
      const resolvedId = await resolveAdminPdfFileId({
        path: storagePath,
        postType: context.postType,
        postId: context.postId,
      });
      const file = await fetchMediaFileBytes(resolvedId);
      setMediaFileId(resolvedId);
      setBytes(file);
      setExpanded(true);
      succeedFetch();
    } catch (caught) {
      collapse();
      failFetch(
        `PDF tidak dapat dibuka. ${caught instanceof Error ? caught.message : "Silakan coba lagi."}`,
      );
    }
  };

  return (
    <NodeViewWrapper
      className="wp-attachment"
      data-pdf-embed={attrs.pdfEmbed ?? undefined}
      data-file-name={attrs.fileName ?? undefined}
      data-file-size={attrs.fileSize ?? undefined}
      data-file-mime={attrs.fileMime ?? undefined}
    >
      <NodeViewContent />
      {isPdfAttachment ? (
        <div className="wp-attachment-chip mt-2 flex flex-col gap-2" contentEditable={false}>
          <button
            type="button"
            className="wp-attachment-chip__toggle inline-flex h-8 w-fit items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 hover:border-slate-300 disabled:cursor-not-allowed disabled:text-slate-400"
            aria-expanded={expanded}
            disabled={pending}
            onClick={() => {
              if (expanded) {
                collapse();
                return;
              }
              void expand();
            }}
          >
            {pending ? "Memuat PDF" : expanded ? "Tutup PDF" : "Lihat PDF"}
          </button>
          {error ? (
            <p className="wp-attachment-chip__status text-xs text-red-600" role="status" aria-live="polite">
              {error}
            </p>
          ) : null}
          {expanded && bytes ? (
            <div ref={viewerHostRef} className="wp-attachment-chip__viewer flex flex-col gap-2">
              <div className="wp-attachment-viewer" data-name={name} />
              <button
                type="button"
                className="wp-attachment-download w-fit text-sm font-medium text-slate-700 underline"
                onClick={() => {
                  if (mediaFileId !== null) void downloadMediaFile(mediaFileId, name);
                }}
              >
                {`Unduh ${name}`}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}

/** Map an anchor href to its allowed storage-relative path, or null. */
function storagePathFromHref(href: string | null): string | null {
  if (!href) return null;

  let pathname: string;
  try {
    pathname = new URL(href, "http://localhost").pathname;
  } catch {
    return null;
  }

  if (!ATTACHMENT_PROXY_STORAGE_PATH_PATTERN.test(pathname)) return null;
  return pathname.slice("/storage/".length);
}