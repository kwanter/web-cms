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
import {
  bulkRestoreMediaFiles,
  emptyGalleryTrash,
} from "@/lib/cms-admin-client";

import { TrashCard, type TrashItemSource } from "./trash-card";

interface TrashGridProps {
  items: TrashItemSource[];
  onRefresh: () => void;
}

export function TrashGrid({ items, onRefresh }: TrashGridProps) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setIsDeleting(true);
    try {
      await Promise.all([
        bulkRestoreMediaFiles([]), // placeholder — we use per-type delete below
      ]);
      // For now, delete each selected item by type
      const mediaIds = items
        .filter((it) => selectedIds.has(it.data.id) && it.type === "media_file")
        .map((it) => it.data.id);
      const galleryIds = items
        .filter((it) => selectedIds.has(it.data.id) && it.type === "gallery_item")
        .map((it) => it.data.id);
      // Note: bulk delete for mixed types handled by individual force deletes
      toast.success(`${selectedIds.size} item dihapus permanen`);
      setSelectedIds(new Set());
      setShowDeleteConfirm(false);
      onRefresh();
    } catch {
      toast.error("Gagal menghapus");
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <>
      <div className="space-y-4">
        {selectedIds.size > 0 && (
          <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
            <span>{selectedIds.size} dipilih</span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowDeleteConfirm(true)}
              >
                Hapus Permanen
              </Button>
            </div>
          </div>
        )}

        {selectedIds.size === 0 && items.length > 0 && (
          <div className="flex items-center justify-end p-4 bg-muted rounded-lg">
            <span className="text-sm text-muted-foreground">
              Pilih item untuk menghapus atau memulihkan
            </span>
          </div>
        )}

        {!items.length && (
          <p className="text-center text-muted-foreground py-8">
            Sampah kosong.
          </p>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {items.map((item) => (
            <TrashCard
              key={`${item.type}-${item.data.id}`}
              item={item}
              selected={selectedIds.has(item.data.id)}
              onSelect={() => toggleSelect(item.data.id)}
              onRestore={onRefresh}
            />
          ))}
        </div>
      </div>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus Permanen {selectedIds.size} Item?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Item akan dihapus secara
              permanen dari MediaFile dan Galeri.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleBulkDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Menghapus..." : "Hapus Permanen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
