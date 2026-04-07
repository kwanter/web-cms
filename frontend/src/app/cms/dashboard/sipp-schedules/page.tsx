"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  getSippScheduleStatus,
  syncSippSchedules,
} from "@/lib/cms-admin-client";

import type { AdminIntegrationRun, AdminSippSchedule } from "@/lib/cms-admin-types";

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

function SyncStatusCard({
  run,
  syncing,
  onSync,
}: {
  run: AdminIntegrationRun | null;
  syncing: boolean;
  onSync: () => void;
}) {
  const statusVariant =
    run?.status === "success"
      ? "default"
      : run?.status === "failed"
        ? "destructive"
        : "secondary";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Status Sinkronisasi SIPP</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <Badge variant={statusVariant}>
            {run?.status ?? "Belum pernah"}
          </Badge>
          {run?.items_synced != null && (
            <span className="text-sm text-muted-foreground">
              {run.items_synced} jadwal disinkronkan
            </span>
          )}
        </div>
        {run?.error_message && (
          <p className="text-sm text-destructive">{run.error_message}</p>
        )}
        {run?.finished_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir: {formatDateTime(run.finished_at)}
          </p>
        )}
        <Button onClick={onSync} disabled={syncing}>
          {syncing ? "Menyinkronkan..." : "Sinkronisasi Sekarang"}
        </Button>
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

  const fetchStatus = useCallback(async () => {
    try {
      const res = await getSippScheduleStatus();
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
      const baseUrl =
        process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ??
        "http://localhost:8000/api/v1";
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

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncSippSchedules();
      await fetchStatus();
      await fetchSchedules();
    } catch (e) {
      console.error(e);
    } finally {
      setSyncing(false);
    }
  };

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

      <SyncStatusCard run={status} syncing={syncing} onSync={handleSync} />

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
                <TableHead>Jam</TableHead>
                <TableHead>Nomor Perkara</TableHead>
                <TableHead>Agenda</TableHead>
                <TableHead>Ruangan</TableHead>
                <TableHead>Para Pihak</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-12 text-muted-foreground">
                    Memuat...
                  </TableCell>
                </TableRow>
              ) : schedules.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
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
                    <TableCell>{s.hearing_time}</TableCell>
                    <TableCell className="font-medium">{s.case_number}</TableCell>
                    <TableCell>{s.agenda}</TableCell>
                    <TableCell>{s.courtroom ?? "-"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.parties_summary ?? "-"}
                    </TableCell>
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
    </div>
  );
}