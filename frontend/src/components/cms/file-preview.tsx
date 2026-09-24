"use client";

import { Download, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { renderPdfViewers, setPdfViewerBytes } from "@/lib/attachment";
import { fetchMediaFileBytes, downloadMediaFile, resolveAdminAssetUrl } from "@/lib/cms-admin-client";
import { formatBytes } from "@/lib/file-utils";

import { MetadataPanel } from "./metadata-panel";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

interface FilePreviewProps {
  file: AdminMediaFile;
  onClose: () => void;
}

/**
 * PDF preview body for the dialog: reads bytes through the credentialed admin
 * transport and hands them to the shared pdf.js renderer in memory (never via
 * an object URL — CSP connect-src does not allow `blob:`). Each dialog open
 * re-authorizes: the bytes are fetched fresh for this MediaFile id.
 */
type PdfPreviewState =
  | { status: "loading" }
  | { status: "ready"; bytes: Uint8Array }
  | { status: "error"; message: string };

/**
 * PDF preview body for the dialog: reads bytes through the credentialed admin
 * transport and hands them to the shared pdf.js renderer in memory (never via
 * an object URL — CSP connect-src does not allow `blob:`). Each dialog open
 * re-authorizes: the bytes are fetched fresh for this MediaFile id.
 */
function PdfFilePreview({ file }: { file: AdminMediaFile }) {
  const [state, setState] = useState<PdfPreviewState>({ status: "loading" });
  const viewerHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMediaFileBytes(file.id)
      .then((bytes) => {
        if (!cancelled) setState({ status: "ready", bytes });
      })
      .catch((caught) => {
        if (cancelled) return;
        setState({
          status: "error",
          message: `PDF tidak dapat dibuka. ${
            caught instanceof Error ? caught.message : "Silakan coba lagi."
          }`,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  useEffect(() => {
    const host = viewerHostRef.current;
    if (state.status !== "ready" || !host) return;
    const placeholder = host.querySelector<HTMLElement>(".wp-attachment-viewer");
    if (!placeholder) return;
    setPdfViewerBytes(placeholder, state.bytes);
    void renderPdfViewers(host).catch(() => {
      setState({ status: "error", message: "PDF tidak dapat dimuat. Silakan coba lagi." });
    });
  }, [state]);

  if (state.status === "error") {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
        <FileText className="h-16 w-16" />
        <p className="text-sm" role="status" aria-live="polite">
          {state.message}
        </p>
      </div>
    );
  }

  if (state.status !== "ready") {
    return (
      <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
        Memuat PDF…
      </p>
    );
  }

  return (
    <div ref={viewerHostRef} className="w-full">
      <div className="wp-attachment-viewer" data-name={file.original_name} />
    </div>
  );
}

export function FilePreview({ file, onClose }: FilePreviewProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const fileUrl = resolveAdminAssetUrl(file.path) || "#";

  const handlePdfDownload = () => {
    setDownloadError(null);
    // A failed credentialed download must surface, not reject silently.
    void downloadMediaFile(file.id, file.original_name).catch(() => {
      setDownloadError("Unduhan gagal. Coba lagi atau periksa koneksi Anda.");
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0"
        showCloseButton
      >
        {/* Header */}
        <DialogHeader className="px-6 pt-6 pb-3 shrink-0">
          <DialogTitle className="truncate pr-8">
            {file.original_name}
          </DialogTitle>
          <DialogDescription className="flex items-center gap-2 text-xs">
            <span>{formatBytes(file.size)}</span>
            <span className="text-muted-foreground/50">•</span>
            <span>{file.mime_type}</span>
            <span className="text-muted-foreground/50">•</span>
            <span>{new Date(file.created_at).toLocaleDateString("id-ID")}</span>
            {file.uploader && (
              <>
                <span className="text-muted-foreground/50">•</span>
                <span>Diunggah oleh {file.uploader.name}</span>
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <Separator />

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] divide-y lg:divide-y-0 lg:divide-x">
            {/* Preview area */}
            <div className="flex items-center justify-center bg-muted/50 p-4 min-h-[300px]">
              {file.mime_type.startsWith("image/") ? (
                <img
                  src={fileUrl}
                  alt={file.alt_text || file.original_name}
                  className="max-h-[60vh] max-w-full object-contain rounded"
                />
              ) : file.mime_type === "application/pdf" ? (
                <PdfFilePreview key={file.id} file={file} />
              ) : file.mime_type.startsWith("video/") ? (
                <video
                  src={fileUrl}
                  controls
                  className="max-h-[60vh] max-w-full rounded"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
                  <FileText className="h-16 w-16" />
                  <p className="text-sm">
                    Pratinjau tidak tersedia untuk jenis berkas ini
                  </p>
                  <Button asChild variant="outline" size="sm">
                    <a href={fileUrl} download={file.original_name}>
                      <Download className="h-4 w-4 mr-2" />
                      Unduh Berkas
                    </a>
                  </Button>
                </div>
              )}
            </div>

            {/* Metadata sidebar */}
            <div className="p-4 space-y-4">
              <h4 className="text-sm font-medium">Metadata</h4>
              <MetadataPanel
                key={refreshKey}
                file={file}
                onUpdate={() => setRefreshKey((prev) => prev + 1)}
              />

              {/* Download for previewable files */}
              {file.mime_type.startsWith("image/") ||
                file.mime_type.startsWith("video/") ||
                (file.mime_type === "application/pdf" && (
                  <Separator className="my-2" />
                ))}
              {file.mime_type === "application/pdf" ? (
                // Private bytes: download goes through the credentialed admin
                // transport; the old public asset URL is dead for PDFs (T06).
                <>
                  <Button variant="outline" className="w-full" onClick={handlePdfDownload}>
                    <Download className="h-4 w-4 mr-2" />
                    Unduh Berkas
                  </Button>
                  {downloadError ? (
                    <p className="text-sm text-destructive" role="alert">
                      {downloadError}
                    </p>
                  ) : null}
                </>
              ) : (
                (file.mime_type.startsWith("image/") || file.mime_type.startsWith("video/")) && (
                  <Button asChild variant="outline" className="w-full">
                    <a href={fileUrl} download={file.original_name}>
                      <Download className="h-4 w-4 mr-2" />
                      Unduh Berkas
                    </a>
                  </Button>
                )
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
