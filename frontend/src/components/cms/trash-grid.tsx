"use client";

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
import { useAsyncAction } from "@/hooks/use-async-action";
import { useAuth } from "@/hooks/use-auth";
import {
  bulkForceDeleteGalleryItems,
  bulkForceDeleteMediaFiles,
} from "@/lib/cms-admin-client";

import { TrashCard, trashItemName, type TrashItemSource } from "./trash-card";

interface TrashGridProps {
  items: TrashItemSource[];
  onRefresh: () => void;
}

/** Type-scoped selection key: media file #7 and gallery item #7 are distinct. */
const keyFor = (item: TrashItemSource) => `${item.type}:${item.data.id}`;

export function TrashGrid({ items, onRefresh }: TrashGridProps) {
  const { hasRole } = useAuth();
  // Permanent delete is admin_it-only on the server (both routes carry
  // admin.role:admin_it); staff_humas keeps restore only.
  const canPurge = hasRole("admin_it");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  // One purge at a time: start() refuses a second run synchronously, so a
  // double click on the confirm button cannot fire two bulk deletes.
  const { state: purge, start: startPurge, succeed: succeedPurge, fail: failPurge } = useAsyncAction();
  const isDeleting = purge.status === "pending";
  // Both entry points funnel here: the bulk bar selects many items, the card
  // button selects exactly one.
  const [deleteTargets, setDeleteTargets] = useState<TrashItemSource[] | null>(null);

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const handleDelete = async () => {
    const targets = deleteTargets ?? [];
    const mediaIds = targets
      .filter((item) => item.type === "media_file")
      .map((item) => item.data.id);
    const galleryIds = targets
      .filter((item) => item.type === "gallery_item")
      .map((item) => item.data.id);

    if (mediaIds.length === 0 && galleryIds.length === 0) {
      setDeleteTargets(null);
      return;
    }

    if (!startPurge()) return;
    try {
      const [mediaResult, galleryResult] = await Promise.allSettled([
        mediaIds.length > 0
          ? bulkForceDeleteMediaFiles(mediaIds)
          : Promise.resolve({ deleted: 0, protected: [] as number[] }),
        galleryIds.length > 0
          ? bulkForceDeleteGalleryItems(galleryIds)
          : Promise.resolve({ deleted: 0, protected: 0 }),
      ]);

      const rejected = [mediaResult, galleryResult].some(
        (result) => result.status === "rejected",
      );
      const protectedCount =
        (mediaResult.status === "fulfilled" ? mediaResult.value.protected.length : 0) +
        (galleryResult.status === "fulfilled" ? galleryResult.value.protected : 0);
      const deletedCount =
        (mediaResult.status === "fulfilled" ? mediaResult.value.deleted : 0) +
        (galleryResult.status === "fulfilled" ? galleryResult.value.deleted : 0);

      if (rejected) {
        toast.error("Gagal menghapus permanen. Muat ulang daftar sampah lalu coba lagi.");
      } else if (protectedCount > 0) {
        toast.warning(
          deletedCount > 0
            ? `Sebagian item dihapus permanen. ${protectedCount} berkas masih dipakai dan dipertahankan.`
            : `${protectedCount} berkas masih dipakai sehingga tidak dapat dihapus permanen.`,
        );
      } else if (deletedCount > 0) {
        toast.success(`${deletedCount} item dihapus permanen`);
      } else {
        toast.info("Tidak ada item yang dihapus. Muat ulang daftar sampah.");
      }

      setSelectedKeys((prev) => {
        const next = new Set(prev);
        targets.forEach((item) => next.delete(keyFor(item)));
        return next;
      });
      setDeleteTargets(null);
      onRefresh();
      succeedPurge();
    } catch (caught) {
      failPurge(caught instanceof Error ? caught.message : "Gagal menghapus permanen.");
    }
  };

  const targetCount = deleteTargets?.length ?? 0;
  const singleTarget = targetCount === 1 ? deleteTargets![0] : null;

  return (
    <>
      <div className="space-y-4">
        {canPurge && selectedKeys.size > 0 && (
          <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
            <span>{selectedKeys.size} dipilih</span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setDeleteTargets(items.filter((item) => selectedKeys.has(keyFor(item))))
                }
              >
                Hapus Permanen
              </Button>
            </div>
          </div>
        )}

        {canPurge && selectedKeys.size === 0 && items.length > 0 && (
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
              selected={selectedKeys.has(keyFor(item))}
              onSelect={() => toggleSelect(keyFor(item))}
              onRestore={onRefresh}
              onRequestDelete={canPurge ? () => setDeleteTargets([item]) : undefined}
              selectable={canPurge}
            />
          ))}
        </div>
      </div>

      <AlertDialog
        open={deleteTargets !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTargets(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {singleTarget
                ? `Hapus "${trashItemName(singleTarget)}" Selamanya?`
                : `Hapus Permanen ${targetCount} Item?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Item yang dipilih akan
              dihapus permanen; berkas yang masih dipakai akan dipertahankan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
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
