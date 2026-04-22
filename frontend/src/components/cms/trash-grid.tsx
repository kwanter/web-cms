"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TrashCard } from "./trash-card";
import type { AdminMediaFile, AdminPaginatedResponse } from "@/lib/cms-admin-types";
import { bulkRestoreMediaFiles } from "@/lib/cms-admin-client";
import { toast } from "sonner";

interface TrashGridProps {
  files: AdminPaginatedResponse<AdminMediaFile>;
  currentPage: number;
  currentType?: string;
  currentSearch?: string;
}

export function TrashGrid({ files, currentPage, currentType, currentSearch }: TrashGridProps) {
  const router = useRouter();
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [isRestoring, setIsRestoring] = useState(false);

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
      router.refresh();
    } catch (error) {
      toast.error("Gagal memulihkan berkas");
      setIsRestoring(false);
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
    <div className="space-y-4">
      {selectedFiles.size > 0 && (
        <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
          <span>{selectedFiles.size} dipilih</span>
          <Button
            onClick={handleBulkRestore}
            disabled={isRestoring}
          >
            {isRestoring ? 'Memulihkan...' : 'Pulihkan Semua'}
          </Button>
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
  );
}
