"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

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
import { Button } from "@/components/ui/button";
import { bulkDeleteMediaFiles, bulkRestoreMediaFiles } from "@/lib/cms-admin-client";

import { TrashCard } from "./trash-card";

import type { AdminMediaFile, AdminPaginatedResponse } from "@/lib/cms-admin-types";

interface TrashGridProps {
  files: AdminPaginatedResponse<AdminMediaFile>;
  currentPage: number;
  currentType?: string;
  currentSearch?: string;
  onActionComplete?: () => void;
}

export function TrashGrid({ files, currentPage, currentType, currentSearch, onActionComplete }: TrashGridProps) {
  const router = useRouter();
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [isRestoring, setIsRestoring] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const toggleSelect = (id: number) => {
    const newSelected = new Set(selectedFiles);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedFiles(newSelected);
  };

  const handleBulkRestore = async () => {
    setIsRestoring(true);
    try {
      const result = await bulkRestoreMediaFiles(Array.from(selectedFiles));
      toast.success(`${result.restored} berkas dipulihkan`);
      setSelectedFiles(new Set());
      onActionComplete?.();
    } catch (error) {
      toast.error("Gagal memulihkan berkas");
      setIsRestoring(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedFiles.size === 0) return;
    setIsDeleting(true);
    try {
      await bulkDeleteMediaFiles(Array.from(selectedFiles));
      toast.success(`${selectedFiles.size} berkas dihapus permanen`);
      setSelectedFiles(new Set());
      setShowDeleteConfirm(false);
      onActionComplete?.();
    } catch (error) {
      toast.error("Gagal menghapus berkas");
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const updateUrl = (updates: { page?: number; type?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (updates.type && updates.type !== 'all') params.set('type', updates.type);
    if (updates.search) params.set('search', updates.search);
    if (updates.page && updates.page > 1) params.set('page', updates.page.toString());

    const query = params.toString();
    router.push(`/cms/dashboard/files/trash${query ? `?${query}` : ''}`);
  };

  return (
    <>
    <div className="space-y-4">
      {selectedFiles.size > 0 && (
        <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
          <span>{selectedFiles.size} dipilih</span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowDeleteConfirm(true)}
            >
              Hapus Permanen
            </Button>
            <Button
              onClick={handleBulkRestore}
              disabled={isRestoring}
            >
              {isRestoring ? 'Memulihkan...' : 'Pulihkan Semua'}
            </Button>
          </div>
        </div>
      )}

      {selectedFiles.size === 0 && files.data?.length > 0 && (
        <div className="flex items-center justify-end p-4 bg-muted rounded-lg">
          <span className="text-sm text-muted-foreground">Pilih berkas untuk menghapus atau memulihkan</span>
        </div>
      )}

      {!files.data?.length && (
        <p className="text-center text-muted-foreground py-8">Tidak ada berkas di sampah.</p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {files.data?.map((file) => (
          <TrashCard
            key={file.id}
            file={file}
            selected={selectedFiles.has(file.id)}
            onSelect={() => toggleSelect(file.id)}
            onRestore={onActionComplete}
          />
        ))}
      </div>

      {files.meta && files.meta.last_page > 1 && (
        <div className="flex justify-center">
          <div className="flex gap-2">
            {currentPage > 1 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => updateUrl({ page: currentPage - 1 })}
              >
                Sebelumnya
              </Button>
            )}
            <span className="flex items-center px-4">
              Halaman {currentPage} dari {files.meta.last_page}
            </span>
            {currentPage < files.meta.last_page && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => updateUrl({ page: currentPage + 1 })}
              >
                Selanjutnya
              </Button>
            )}
          </div>
        </div>
      )}
    </div>

    {/* Permanent Delete Confirmation */}
    <AlertDialog
      open={showDeleteConfirm}
      onOpenChange={setShowDeleteConfirm}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Permanen {selectedFiles.size} Berkas?</AlertDialogTitle>
          <AlertDialogDescription>
            Tindakan ini tidak dapat dibatalkan. Berkas akan dihapus secara permanen dan tidak dapat dipulihkan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={handleBulkDelete}
            disabled={isDeleting}
          >
            {isDeleting ? 'Menghapus...' : 'Hapus Permanen'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
