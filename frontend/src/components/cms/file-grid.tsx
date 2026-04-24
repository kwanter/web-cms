"use client";

import {
  Star,
  Eye,
  Trash2,
  Image,
  Video,
  FileText,
  File,
  FolderOpen,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  bulkTrashMediaFiles,
  toggleFileFavorite,
  resolveAdminAssetUrl,
} from "@/lib/cms-admin-client";
import { formatBytes } from "@/lib/file-utils";

import { FileFilters } from "./file-filters";
import { FilePreview } from "./file-preview";
import { FileTypeBadge } from "./file-type-badge";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

interface FileGridProps {
  files: {
    data: AdminMediaFile[];
    meta: { current_page: number; last_page: number; total: number };
  };
  currentPage: number;
  currentType?: string;
  currentSearch?: string;
  onActionComplete?: () => void;
}

export function FileGrid({
  files,
  currentPage,
  currentType,
  currentSearch,
  onActionComplete,
}: FileGridProps) {
  const router = useRouter();
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [previewFile, setPreviewFile] = useState<AdminMediaFile | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [favoriteUpdating, setFavoriteUpdating] = useState<Set<number>>(
    new Set()
  );

  const toggleSelect = (id: number) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!files?.data) return;
    if (selectedFiles.size === files.data.length) {
      setSelectedFiles(new Set());
    } else {
      setSelectedFiles(new Set(files.data.map((f) => f.id)));
    }
  };

  const updateUrl = (updates: {
    page?: number;
    type?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (updates.type && updates.type !== "all") params.set("type", updates.type);
    if (updates.search) params.set("search", updates.search);
    if (updates.page && updates.page > 1)
      params.set("page", updates.page.toString());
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
      await bulkTrashMediaFiles(Array.from(selectedFiles));
      setSelectedFiles(new Set());
      setShowDeleteConfirm(false);
      onActionComplete?.();
    } catch {
      // handled by UI state
    }
  };

  const handleToggleFavorite = async (id: number, current: boolean) => {
    setFavoriteUpdating((prev) => new Set(prev).add(id));
    try {
      await toggleFileFavorite(id, current);
      onActionComplete?.();
    } catch {
      // handled by UI state
    } finally {
      setFavoriteUpdating((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const getFileIcon = (file: AdminMediaFile) => {
    if (file.is_image) return <Image className="h-10 w-10 text-muted-foreground" />;
    if (file.is_video) return <Video className="h-10 w-10 text-muted-foreground" />;
    if (file.is_pdf) return <FileText className="h-10 w-10 text-muted-foreground" />;
    return <File className="h-10 w-10 text-muted-foreground" />;
  };

  return (
    <div className="space-y-6">
      <FileFilters
        currentType={currentType}
        currentSearch={currentSearch}
        onTypeChange={handleTypeChange}
        onSearch={handleSearch}
        selectedCount={selectedFiles.size}
        onDeleteClick={() => setShowDeleteConfirm(true)}
      />

      {/* Select All Bar */}
      {files?.data && files.data.length > 0 && (
        <div className="flex items-center gap-2">
          <Checkbox
            checked={selectedFiles.size === files.data.length}
            onCheckedChange={toggleSelectAll}
            id="select-all"
          />
          <label htmlFor="select-all" className="text-sm text-muted-foreground cursor-pointer">
            Pilih Semua ({files.data.length})
          </label>
          {selectedFiles.size > 0 && (
            <Badge variant="secondary">{selectedFiles.size} dipilih</Badge>
          )}
        </div>
      )}

      {/* Empty State */}
      {!files?.data || files.data.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <File className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">
              Tidak Ada Berkas
            </h3>
            <p className="text-muted-foreground mb-4 text-center max-w-sm">
              {currentSearch || currentType
                ? "Coba ubah filter pencarian Anda."
                : "Unggah berkas pertama Anda untuk memulai."}
            </p>
            {!(currentSearch || currentType) && (
              <Button asChild>
                <a href="/cms/dashboard/files/new">Unggah Berkas</a>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* File Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {files.data.map((file) => (
              <Card
                key={file.id}
                className={`group overflow-hidden cursor-pointer transition-all hover:shadow-md ${
                  selectedFiles.has(file.id) ? "ring-2 ring-primary" : ""
                }`}
              >
                {/* Thumbnail */}
                <div
                  className="relative aspect-square bg-muted"
                  onClick={() => setPreviewFile(file)}
                >
                  {file.is_image ? (
                    <img
                      src={resolveAdminAssetUrl(file.path) || file.url}
                      alt={file.alt_text || file.original_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="flex items-center justify-center w-full h-full">
                      {getFileIcon(file)}
                    </div>
                  )}

                  {/* Selection checkbox */}
                  <div
                    className="absolute top-2 left-2 z-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={selectedFiles.has(file.id)}
                      onCheckedChange={() => toggleSelect(file.id)}
                      className="bg-white/80 backdrop-blur-sm"
                    />
                  </div>

                  {/* Type badge */}
                  <div className="absolute top-2 right-2">
                    <FileTypeBadge file={file} />
                  </div>

                  {/* Hover overlay */}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewFile(file);
                      }}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleFavorite(file.id, file.is_favorite);
                      }}
                      disabled={favoriteUpdating.has(file.id)}
                    >
                      <Star
                        className={`h-4 w-4 ${file.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`}
                      />
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFiles(new Set([file.id]));
                        setShowDeleteConfirm(true);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Favorite indicator */}
                  {file.is_favorite && (
                    <Star className="absolute bottom-2 right-2 h-4 w-4 fill-yellow-400 text-yellow-400" />
                  )}
                </div>

                {/* Info */}
                <CardFooter className="p-3 flex-col items-start gap-1">
                  <p
                    className="text-sm font-medium truncate w-full"
                    title={file.original_name}
                  >
                    {file.original_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(file.size)}
                  </p>
                  {file.collections && file.collections.length > 0 && (
                    <div className="flex gap-1 flex-wrap mt-1">
                      {file.collections.slice(0, 2).map((c) => (
                        <span
                          key={c.id}
                          className="inline-flex items-center gap-0.5 text-xs text-muted-foreground"
                        >
                          <FolderOpen className="h-3 w-3" />
                          {c.name}
                        </span>
                      ))}
                      {file.collections.length > 2 && (
                        <span className="text-xs text-muted-foreground">
                          +{file.collections.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </CardFooter>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {files.meta.last_page > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Halaman {currentPage} dari {files.meta.last_page} ({files.meta.total}{" "}
                berkas)
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => handlePageChange(currentPage - 1)}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= files.meta.last_page}
                  onClick={() => handlePageChange(currentPage + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* File Preview */}
      {previewFile && (
        <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />
      )}

      {/* Delete Confirmation */}
      <AlertDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus {selectedFiles.size} Berkas?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Berkas akan dihapus secara
              permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
