"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resolveAdminAssetUrl, bulkDeleteMediaFiles, toggleFileFavorite } from "@/lib/cms-admin-client";

import { FileFilters } from "./file-filters";
import { FilePreview } from "./file-preview";

import type { AdminMediaFile } from "@/lib/cms-admin-types";


interface FileGridProps {
  files: { data: AdminMediaFile[]; meta: { current_page: number; last_page: number; total: number } };
  currentPage: number;
  currentType?: string;
  currentSearch?: string;
}

export function FileGrid({ files, currentPage, currentType, currentSearch }: FileGridProps) {
  const router = useRouter();
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [previewFile, setPreviewFile] = useState<AdminMediaFile | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [favoriteUpdating, setFavoriteUpdating] = useState<Set<number>>(new Set());

  if (!files?.meta) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">Memuat berkas...</p>
      </div>
    );
  }

  const toggleSelect = (id: number) => {
    const newSelected = new Set(selectedFiles);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedFiles(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedFiles.size === files.data.length) {
      setSelectedFiles(new Set());
    } else {
      setSelectedFiles(new Set(files.data.map((f) => f.id)));
    }
  };

  const updateUrl = (updates: { page?: number; type?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (updates.type && updates.type !== "all") params.set("type", updates.type);
    if (updates.search) params.set("search", updates.search);
    if (updates.page && updates.page > 1) params.set("page", updates.page.toString());

    const query = params.toString();
    router.push(`/cms/dashboard/files${query ? `?${query}` : ""}`);
  };

  const handleTypeChange = (type: string) => {
    setSelectedFiles(new Set());
    updateUrl({ type: type === "all" ? undefined : type, page: 1 });
  };

  const handleSearch = (search: string) => {
    setSelectedFiles(new Set());
    updateUrl({ search: search || undefined, page: 1 });
  };

  const handlePageChange = (page: number) => {
    updateUrl({ page, type: currentType, search: currentSearch });
  };

  const handleDelete = async () => {
    if (selectedFiles.size === 0) return;

    try {
      await bulkDeleteMediaFiles(Array.from(selectedFiles));
      setSelectedFiles(new Set());
      setShowDeleteConfirm(false);
      router.refresh();
    } catch {
      // Error handling - could show toast notification
    }
  };

  const handleToggleFavorite = async (id: number, currentFavorite: boolean) => {
    setFavoriteUpdating((prev) => new Set(prev).add(id));
    try {
      await toggleFileFavorite(id, currentFavorite);
      router.refresh();
    } catch {
      // Error handling - could show toast notification
    } finally {
      setFavoriteUpdating((prev) => {
        const newSet = new Set(prev);
        newSet.delete(id);
        return newSet;
      });
    }
  };

  const getFileIcon = (file: AdminMediaFile): string => {
    if (file.mime_type.startsWith("image/")) return "🖼️";
    if (file.mime_type.startsWith("video/")) return "🎬";
    if (file.mime_type === "application/pdf") return "📄";
    return "📎";
  };

  return (
    <>
      <FileFilters
        currentType={currentType}
        currentSearch={currentSearch}
        onTypeChange={handleTypeChange}
        onSearch={handleSearch}
        selectedCount={selectedFiles.size}
        onDeleteClick={() => setShowDeleteConfirm(true)}
      />

      {files.data.length === 0 ? (
        <div className="file-grid--empty">
          <p>Tidak ada berkas ditemukan.</p>
        </div>
      ) : (
        <>
          <div className="file-grid">
            <label className="file-grid__select-all">
              <input
                type="checkbox"
                checked={selectedFiles.size === files.data.length}
                onChange={toggleSelectAll}
              />
              <span>Pilih Semua</span>
            </label>

            {files.data.map((file) => (
              <div
                key={file.id}
                className={`file-card ${selectedFiles.has(file.id) ? "file-card--selected" : ""}`}
                onClick={() => setPreviewFile(file)}
              >
                <div className="file-card__preview">
                  {file.mime_type.startsWith("image/") ? (
                    <img
                      src={resolveAdminAssetUrl(file.path) || ""}
                      alt={file.original_name}
                      className="file-card__image"
                    />
                  ) : (
                    <div className="file-card__icon">{getFileIcon(file)}</div>
                  )}
                </div>
                <div className="file-card__info">
                  <input
                    type="checkbox"
                    checked={selectedFiles.has(file.id)}
                    onChange={() => toggleSelect(file.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="file-card__checkbox"
                  />
                  <span className="file-card__name" title={file.original_name}>
                    {file.original_name}
                  </span>
                  <span className="file-card__meta">
                    {file.mime_type.split("/")[1]?.toUpperCase() || "FILE"}
                  </span>

                  {/* Collection badges */}
                  {file.collections && file.collections.length > 0 && (
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {file.collections.map((c) => (
                        <Badge key={c.id} variant="secondary" className="text-xs">
                          {c.name}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {/* Favorite button */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 mt-2"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleFavorite(file.id, file.is_favorite);
                    }}
                    disabled={favoriteUpdating.has(file.id)}
                    title={file.is_favorite ? "Hapus dari Favorit" : "Tambah ke Favorit"}
                  >
                    <Star
                      className={`h-4 w-4 ${file.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`}
                    />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {files.meta.last_page > 1 && (
            <div className="file-pagination">
              <button
                disabled={currentPage === 1}
                onClick={() => handlePageChange(currentPage - 1)}
                className="btn btn--secondary"
              >
                ← Sebelumnya
              </button>
              <span className="file-pagination__info">
                Halaman {currentPage} dari {files.meta.last_page}
              </span>
              <button
                disabled={currentPage === files.meta.last_page}
                onClick={() => handlePageChange(currentPage + 1)}
                className="btn btn--secondary"
              >
                Selanjutnya →
              </button>
            </div>
          )}
        </>
      )}

      {previewFile && (
        <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />
      )}

      {showDeleteConfirm && selectedFiles.size > 0 && (
        <div className="dialog-overlay" onClick={() => setShowDeleteConfirm(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>Hapus {selectedFiles.size} Berkas?</h3>
            <p>Tindakan ini tidak dapat dibatalkan.</p>
            <div className="dialog__actions">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="btn btn--secondary"
              >
                Batal
              </button>
              <button onClick={handleDelete} className="btn btn--danger">
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
