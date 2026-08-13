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

export interface SyncDateModalProps {
  open: boolean;
  date: string;
  onDateChange: (v: string) => void;
  onConfirm: () => void;
  onClose: () => void;
  syncing: boolean;
}

export function SyncDateModal({
  open,
  date,
  onDateChange,
  onConfirm,
  onClose,
  syncing,
}: SyncDateModalProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sinkronisasi Tanggal Terpilih</DialogTitle>
          <DialogDescription>
            Pilih satu tanggal untuk menyinkronkan jadwal dari SIPP.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <label className="text-sm font-medium">Tanggal</label>
          <input
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={syncing}>
            Batal
          </Button>
          <Button onClick={onConfirm} disabled={syncing || !date}>
            {syncing ? "Menyinkronkan..." : "Sinkronkan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
