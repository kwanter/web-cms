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
import {
  STATISTIC_MONTH_OPTIONS,
  statisticYearOptions,
} from "@/lib/statistics-utils";

interface StatisticSyncDialogProps {
  open: boolean;
  month: string;
  year: string;
  syncing: boolean;
  onMonthChange: (value: string) => void;
  onYearChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function StatisticSyncDialog({
  open,
  month,
  year,
  syncing,
  onMonthChange,
  onYearChange,
  onCancel,
  onConfirm,
}: StatisticSyncDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sinkronisasi dari SIPP</DialogTitle>
          <DialogDescription>
            Ambil data statistik perkara dari SIPP untuk periode tertentu.
            Data yang sudah ada akan diperbarui, bukan ditambahkan ulang.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-3">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="sync-month" className="text-sm font-medium">Bulan</label>
            <select
              id="sync-month"
              value={month}
              onChange={(e) => onMonthChange(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            >
              {STATISTIC_MONTH_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 space-y-1.5">
            <label htmlFor="sync-year" className="text-sm font-medium">Tahun</label>
            <select
              id="sync-year"
              value={year}
              onChange={(e) => onYearChange(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            >
              {statisticYearOptions().map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={syncing}>
            Batal
          </Button>
          <Button onClick={onConfirm} disabled={syncing}>
            {syncing ? "Menyinkronkan..." : "Sinkronkan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
