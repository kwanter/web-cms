"use client";

import { Download, FileText } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { resolveAdminAssetUrl } from "@/lib/cms-admin-client";
import { formatBytes } from "@/lib/file-utils";

import { MetadataPanel } from "./metadata-panel";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

interface FilePreviewProps {
  file: AdminMediaFile;
  onClose: () => void;
}

export function FilePreview({ file, onClose }: FilePreviewProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  const fileUrl = resolveAdminAssetUrl(file.path) || "#";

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
                <iframe
                  src={fileUrl}
                  className="w-full h-[60vh] rounded border"
                  title={file.original_name}
                />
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
              {(file.mime_type.startsWith("image/") ||
                file.mime_type.startsWith("video/") ||
                file.mime_type === "application/pdf") && (
                <Button asChild variant="outline" className="w-full">
                  <a href={fileUrl} download={file.original_name}>
                    <Download className="h-4 w-4 mr-2" />
                    Unduh Berkas
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
