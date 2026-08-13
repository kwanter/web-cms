"use client";

import { SyncDateModal } from "@/components/cms/sipp-sync-date-modal";
import { SyncStatusCard } from "@/components/cms/sipp-sync-status-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useSippSchedules } from "@/hooks/use-sipp-schedules";
import { formatDate } from "@/lib/sipp-utils";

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
  const {
    sippRun,
    stats,
    schedules,
    loading,
    page,
    totalPages,
    total,
    setPage,
    date,
    setDate,
    search,
    setSearch,
    syncing,
    lockMessage,
    syncDateOpen,
    setSyncDateOpen,
    syncDate,
    setSyncDate,
    runSync,
  } = useSippSchedules();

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
              onChange={(e) => setDate(e.target.value)}
              className="max-w-xs"
            />
            <Input
              placeholder="Cari nomor perkara atau agenda..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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
              {loading && !schedules ? (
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
                    <TableCell>{formatDate(s.hearing_date)}</TableCell>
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
