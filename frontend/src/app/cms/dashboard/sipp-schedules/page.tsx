"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getBrowserApiBase } from "@/lib/api-config";
import {
  AdminApiError,
  getSippScheduleStatus,
  syncSippSchedules,
} from "@/lib/cms-admin-client";

import type {
  AdminIntegrationRun,
  AdminIntegrationRunStatus,
  AdminSippSchedule,
  AdminSippStatusResponse,
  AdminSippSyncConflictResponse,
} from "@/lib/cms-admin-types";

type SyncAction = "rolling" | "date";

function formatDateTime(dt: string | null): string {
  if (!dt) return "-";
  return new Date(dt).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(d: string): string {
  return new Date(d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function SyncStatusCard({
  run,
  syncing,
  lockMessage,
  onSyncRolling,
  onSyncDate,
}: {
  run: AdminIntegrationRun | null;
  syncing: boolean;
  lockMessage: string | null;
  onSyncRolling: () => void;
  onSyncDate: () => void;
}) {
  const statusLabel: Record<AdminIntegrationRunStatus, string> = {
    running: "Berjalan",
    success: "Berhasil",
    partial: "Sebagian",
    failed: "Gagal",
  };

  const statusVariant =
    run?.status === "success"
      ? "default"
      : run?.status === "failed"
        ? "destructive"
        : run?.status === "partial"
          ? "secondary"
          : "outline";

  const statusBadgeClass =
    run?.status === "partial"
      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40"
      : undefined;

  const meta = run?.meta;
  const failedDates = meta?.failed_dates ?? [];
  const warnings = meta?.warnings ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Status Sinkronisasi SIPP</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {lockMessage && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            {lockMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={statusVariant} className={statusBadgeClass}>
            {run ? statusLabel[run.status] : "Belum pernah"}
          </Badge>
          {run?.items_synced != null && (
            <span className="text-sm text-muted-foreground">
              {run.items_synced} jadwal disinkronkan
            </span>
          )}
          {meta?.rows_deactivated != null && meta.rows_deactivated > 0 && (
            <span className="text-sm text-muted-foreground">
              {meta.rows_deactivated} dinonaktifkan
            </span>
          )}
        </div>

        {run?.status === "running" && (
          <p className="text-sm text-muted-foreground">
            Sinkronisasi sedang berjalan...
          </p>
        )}

        {run?.error_message && (
          <p className="text-sm text-destructive">{run.error_message}</p>
        )}

        {failedDates.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Tanggal gagal:</p>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {failedDates.map((f) => (
                <li key={f.date}>
                  <span className="font-medium text-foreground">
                    {formatDate(f.date)}
                  </span>
                  {" — "}
                  {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Peringatan:</p>
            <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {run?.finished_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir: {formatDateTime(run.finished_at)}
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Button onClick={onSyncRolling} disabled={syncing}>
            {syncing ? "Menyinkronkan..." : "Sinkronisasi Rolling Window"}
          </Button>
          <Button variant="outline" onClick={onSyncDate} disabled={syncing}>
            Sinkronisasi Tanggal Terpilih
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ScheduleStats({
  stats,
}: {
  stats: { total: number; active: number };
}) {
  return (
    <div className="flex gap-4">
      <div className="text-sm">
        <span className="text-muted-foreground">Total: </span>
        <span className="font-medium">{stats.total}</span>
      </div>
      <div className="text-sm">
        <span className="text-muted-foreground">Aktif: </span>
        <span className="font-medium">{stats.active}</span>
      </div>
    </div>
  );
}

function SyncDateModal({
  open,
  onClose,
  date,
  onDateChange,
  onConfirm,
  syncing,
}: {
  open: boolean;
  date: string;
  onDateChange: (v: string) => void;
  onConfirm: () => void;
  onClose: () => void;
  syncing: boolean;
}) {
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

export default function SippSchedulesPage() {
  const [status, setStatus] = useState<AdminIntegrationRun | null>(null);
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [schedules, setSchedules] = useState<AdminSippSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");
  const [syncDateOpen, setSyncDateOpen] = useState(false);
  const [syncDate, setSyncDate] = useState(() => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  });
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res: AdminSippStatusResponse = await getSippScheduleStatus();
      setStatus(res.data);
      setStats(res.stats);
    } catch {
      /* non-blocking */
    }
  }, []);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page };
      if (date) params.date = date;
      if (search) params.search = search;
      const query = new URLSearchParams(
        Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== ""),
        ) as Record<string, string>,
      ).toString();
      const baseUrl = getBrowserApiBase();
      const res = await fetch(`${baseUrl}/admin/sipp-schedules?${query}`, {
        credentials: "include",
      });
      const data = await res.json();
      setSchedules(Array.isArray(data.data) ? data.data : []);
      setPage(data.meta?.current_page ?? 1);
      setTotalPages(data.meta?.last_page ?? 1);
      setTotal(data.meta?.total ?? 0);
    } catch {
      /* handled */
    } finally {
      setLoading(false);
    }
  }, [page, date, search]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    void fetchSchedules();
  }, [fetchSchedules]);

  // Poll while a run is in-flight so the card converges on a terminal state
  // without a manual refresh. Stops once the latest run is terminal.
  useEffect(() => {
    if (status?.status !== "running") return;
    const id = setInterval(() => {
      void fetchStatus();
    }, 4000);
    return () => clearInterval(id);
  }, [status, fetchStatus]);

  const runSync = async (action: SyncAction, selectedDate?: string) => {
    setSyncing(true);
    setLockMessage(null);
    try {
      await syncSippSchedules(action === "date" ? selectedDate : undefined);
      await fetchStatus();
      await fetchSchedules();
    } catch (e) {
      if (e instanceof AdminApiError && e.status === 409) {
        const payload = (e.data ?? {}) as AdminSippSyncConflictResponse;
        const activeRunId = payload.active_run_id ?? null;
        setLockMessage(
          activeRunId
            ? `Sinkronisasi lain sedang berjalan (run #${activeRunId}). Coba lagi sebentar.`
            : "Sinkronisasi lain sedang berjalan. Coba lagi sebentar.",
        );
        // Surface the still-running run so the card reflects reality.
        await fetchStatus();
      } else {
        // Non-lock errors: keep the card truthful; fetchStatus may show a failed run.
        await fetchStatus();
      }
    } finally {
      setSyncing(false);
      setSyncDateOpen(false);
    }
  };

  const sippRun = status;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jadwal Sidang SIPP</h1>
          <p className="text-sm text-muted-foreground">
            Data dari sipp.pn-tanahgrogot.go.id
          </p>
        </div>
        <ScheduleStats stats={stats} />
      </div>

      <SyncStatusCard
        run={sippRun}
        syncing={syncing}
        lockMessage={lockMessage}
        onSyncRolling={() => void runSync("rolling")}
        onSyncDate={() => setSyncDateOpen(true)}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Jadwal</CardTitle>
          <div className="flex gap-2 mt-2">
            <Input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            />
            <Input
              placeholder="Cari nomor perkara atau agenda..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tanggal</TableHead>
                <TableHead>Nomor Perkara</TableHead>
                <TableHead>Agenda</TableHead>
                <TableHead>Ruang Sidang</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-12 text-muted-foreground">
                    Memuat...
                  </TableCell>
                </TableRow>
              ) : schedules.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-24 text-center text-muted-foreground"
                  >
                    Tidak ada jadwal ditemukan.
                  </TableCell>
                </TableRow>
              ) : (
                schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      {new Date(s.hearing_date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="font-medium">{s.case_number}</TableCell>
                    <TableCell>{s.agenda}</TableCell>
                    <TableCell>{s.courtroom ?? "-"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                Halaman {page} dari {totalPages} ({total} jadwal)
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <SyncDateModal
        open={syncDateOpen}
        date={syncDate}
        onDateChange={setSyncDate}
        onConfirm={() => void runSync("date", syncDate)}
        onClose={() => setSyncDateOpen(false)}
        syncing={syncing}
      />
    </div>
  );
}
