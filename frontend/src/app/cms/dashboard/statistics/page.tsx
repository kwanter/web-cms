"use client";

import Link from "next/link";

import { StatisticDeleteDialog } from "@/components/cms/statistic-delete-dialog";
import { StatisticSyncDialog } from "@/components/cms/statistic-sync-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useStatistics } from "@/hooks/use-statistics";
import {
  formatStatisticDate,
  formatStatisticNumber,
} from "@/lib/statistics-utils";

export default function StatisticsPage() {
  const {
    page,
    setPage,
    perPage,
    setPerPage,
    totalPages,
    total,
    rangeStart,
    rangeEnd,
    search,
    setSearch,
    items,
    loading,
    deleteTarget,
    setDeleteTarget,
    deleting,
    handleDelete,
    syncOpen,
    setSyncOpen,
    syncMonth,
    setSyncMonth,
    syncYear,
    setSyncYear,
    syncing,
    handleSync,
  } = useStatistics();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Statistik Perkara</h1>
          <p className="text-sm text-muted-foreground">
            {total} data statistik total
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setSyncOpen(true)}
          >
            Sinkronisasi dari SIPP
          </Button>
          <Link href="/cms/dashboard/statistics/new">
            <Button>+ Tambah Statistik</Button>
          </Link>
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3">
        <Input
          placeholder="Cari tipe perkara..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="max-w-xs"
        />
      </div>

      {/* Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[20%]">Periode</TableHead>
              <TableHead>Tipe Perkara</TableHead>
              <TableHead>Klasifikasi</TableHead>
              <TableHead className="text-right">Masuk</TableHead>
              <TableHead className="text-right">Putus</TableHead>
              <TableHead className="text-right">Sisa</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={8} className="h-12 text-muted-foreground">
                    Memuat...
                  </TableCell>
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Tidak ada statistik ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">
                    {item.period}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/cms/dashboard/statistics/${item.id}/edit`}
                      className="hover:underline"
                    >
                      {item.case_type}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {item.classification}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatStatisticNumber(item.perkara_masuk)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatStatisticNumber(item.putus)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatStatisticNumber(item.sisa)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatStatisticDate(item.created_at)}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">
                          ...
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/cms/dashboard/statistics/${item.id}/edit`}>
                            Edit
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteTarget(item)}
                        >
                          Hapus
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {(totalPages > 1 || total > 0) && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-foreground">
              Menampilkan {rangeStart}–{rangeEnd} dari {total}
            </p>
            <label htmlFor="per-page" className="text-sm text-muted-foreground">
              Tampilkan
            </label>
            <select
              id="per-page"
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-md border border-input bg-transparent px-2 py-1 text-sm"
            >
              <option value={15}>15</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
          {totalPages > 1 && (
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
          )}
        </div>
      )}

      <StatisticSyncDialog
        open={syncOpen}
        month={syncMonth}
        year={syncYear}
        syncing={syncing}
        onMonthChange={setSyncMonth}
        onYearChange={setSyncYear}
        onCancel={() => setSyncOpen(false)}
        onConfirm={handleSync}
      />

      <StatisticDeleteDialog
        target={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
