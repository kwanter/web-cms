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

import type { ReactNode } from "react";

interface ResourceDeleteDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResourceDeleteDialog({
  open,
  title,
  description,
  deleting,
  onCancel,
  onConfirm,
}: ResourceDeleteDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        // Dismissals (X, Escape, outside click) are ignored while the delete
        // is in flight — the disabled footer buttons already forbid closing.
        if (!isOpen && !deleting) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={deleting}>
            Batal
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={deleting}>
            {deleting ? "Menghapus..." : "Hapus"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
