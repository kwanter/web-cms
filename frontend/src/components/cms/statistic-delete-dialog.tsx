"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { AdminCaseStatistic } from "@/lib/cms-admin-types";

interface StatisticDeleteDialogProps {
  target: AdminCaseStatistic | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function StatisticDeleteDialog({
  target,
  deleting,
  onCancel,
  onConfirm,
}: StatisticDeleteDialogProps) {
  return (
    <Dialog
      open={!!target}
      onOpenChange={(open) => !open && onCancel()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hapus Statistik</DialogTitle>
          <DialogDescription>
            Apakah Anda yakin ingin menghapus statistik &ldquo;{target?.case_type}&rdquo;?
            Tindakan ini tidak dapat dibatalkan.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={deleting}
          >
            Batal
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting ? "Menghapus..." : "Hapus"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
