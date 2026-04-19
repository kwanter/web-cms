"use client";

import { useState } from "react";

import { resolveAdminAssetUrl } from "@/lib/cms-admin-client";
import { MetadataPanel } from "./metadata-panel";
import type { AdminMediaFile } from "@/lib/cms-admin-types";

interface FilePreviewProps {
  file: AdminMediaFile;
  onClose: () => void;
}

export function FilePreview({ file, onClose }: FilePreviewProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  const formatBytes = (bytes: number): string => {
    const units = ["B", "KB", "MB", "GB"];
    let size = bytes;
    let unit = 0;

    while (size >= 1024 && unit < 3) {
      size /= 1024;
      unit++;
    }

    return `${size.toFixed(1)} ${units[unit]}`;
  };

  const fileUrl = resolveAdminAssetUrl(file.path) || "#";

  return (
    <div className="file-preview-overlay" onClick={onClose}>
      <div className="file-preview" onClick={(e) => e.stopPropagation()}>
        <button className="file-preview__close" onClick={onClose}>
          ×
        </button>

        <div className="file-preview__content">
          {file.mime_type.startsWith("image/") ? (
            <img
              src={fileUrl}
              alt={file.original_name}
              className="file-preview__image"
            />
          ) : file.mime_type === "application/pdf" ? (
            <iframe
              src={fileUrl}
              className="file-preview__pdf"
              title={file.original_name}
            />
          ) : file.mime_type.startsWith("video/") ? (
            <video
              src={fileUrl}
              controls
              className="file-preview__video"
            />
          ) : (
            <div className="file-preview__placeholder">
              <span className="file-preview__icon">📎</span>
              <p>Pratinjau tidak tersedia untuk jenis berkas ini</p>
            </div>
          )}
        </div>

        <div className="file-preview__info">
          <h3 className="file-preview__name">{file.original_name}</h3>
          <div className="file-preview__meta">
            <span>{formatBytes(file.size)}</span>
            <span>•</span>
            <span>{file.mime_type}</span>
            <span>•</span>
            <span>{new Date(file.created_at).toLocaleDateString("id-ID")}</span>
          </div>
          {file.uploader && (
            <p className="file-preview__uploader">
              Diunggah oleh {file.uploader.name}
            </p>
          )}

          {/* Metadata editing panel */}
          <div className="file-preview__metadata">
            <h4 className="text-sm font-medium mb-3">Metadata</h4>
            <MetadataPanel
              key={refreshKey}
              file={file}
              onUpdate={() => setRefreshKey((prev) => prev + 1)}
            />
          </div>

          <a
            href={fileUrl}
            download={file.original_name}
            className="btn btn--primary"
          >
            Unduh Berkas
          </a>
        </div>
      </div>
    </div>
  );
}
