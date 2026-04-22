"use client";

import { useEffect, useState } from "react";
import { getTrashedMediaFiles, restoreMediaFile, emptyTrash } from "@/lib/cms-admin-client";
import type { AdminMediaFile } from "@/lib/cms-admin-types";
import { Button } from "@/components/ui/button";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

export function TrashView() {
  const [files, setFiles] = useState<AdminMediaFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [restoringIds, setRestoringIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    loadTrash();
  }, []);

  async function loadTrash() {
    setIsLoading(true);
    try {
      const result = await getTrashedMediaFiles({ per_page: 100 });
      setFiles(result.data);
    } catch (error) {
      toast.error("Gagal memuat sampah");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRestore(id: number) {
    setRestoringIds(prev => new Set(prev).add(id));
    try {
      await restoreMediaFile(id);
      setFiles(files.filter(f => f.id !== id));
      toast.success("File dipulihkan");
    } catch (error) {
      toast.error("Gagal memulihkan file");
    } finally {
      setRestoringIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleEmptyTrash() {
    if (!confirm("Hapus permanen semua file di sampah yang sudah kedaluwarsa?")) return;

    try {
      const result = await emptyTrash();
      setFiles([]);
      toast.success(`${result.deleted} file dihapus permanen`);
    } catch (error) {
      toast.error("Gagal mengosongkan sampah");
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Sampah</h2>
          <p className="text-sm text-muted-foreground">
            {files.length} file di sampah • Dihapus permanen setelah 30 hari
          </p>
        </div>
        {files.length > 0 && (
          <Button variant="destructive" onClick={handleEmptyTrash}>
            <Trash2 className="mr-2 h-4 w-4" />
            Kosongkan Sampah
          </Button>
        )}
      </div>

      {files.length === 0 ? (
        <div className="text-center py-12 border rounded-lg">
          <Trash2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">Sampah Kosong</h3>
          <p className="text-muted-foreground">Tidak ada file di sampah</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {files.map((file) => (
            <div key={file.id} className="relative group border rounded-lg overflow-hidden">
              <div className="aspect-square bg-muted">
                {file.is_image ? (
                  <img
                    src={file.url}
                    alt={file.original_name}
                    className="w-full h-full object-cover opacity-50"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Trash2 className="h-8 w-8 text-muted-foreground" />
                  </div>
                )}
              </div>
              <div className="p-2">
                <p className="text-xs truncate">{file.original_name}</p>
                <p className="text-xs text-muted-foreground">
                  {file.deleted_at && `Dihapus ${new Date(file.deleted_at).toLocaleDateString('id-ID')}`}
                </p>
              </div>
              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Button
                  size="sm"
                  onClick={() => handleRestore(file.id)}
                  disabled={restoringIds.has(file.id)}
                >
                  <RotateCcw className="h-4 w-4 mr-1" />
                  {restoringIds.has(file.id) ? 'Memulihkan...' : 'Pulihkan'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
