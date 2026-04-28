"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";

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
import { adminList, adminDelete, syncCaseStatistics } from "@/lib/cms-admin-client";

import type { AdminCaseStatistic, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function StatisticsPage() {
  const [items, setItems] = useState<AdminCaseStatistic[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(0);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminCaseStatistic | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncMonth, setSyncMonth] = useState(
    new Date().toLocaleDateString("id-ID", { month: "2-digit" }).replace(/\D/g, "").padStart(2, "0"),
  );
  const [syncYear, setSyncYear] = useState(new Date().getFullYear().toString());
  const [syncing, setSyncing] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number | undefined> = { page, per_page: perPage };
      if (search) params.search = search;

      const res = await adminList<AdminPaginatedResponse<AdminCaseStatistic>>(
        "admin/case-statistics",
        params,
      );
      setItems(Array.isArray(res.data) ? res.data : []);
      if (res.meta) {
        setTotalPages(res.meta.last_page);
        setTotal(res.meta.total);
        const start = (res.meta.current_page - 1) * res.meta.per_page + 1;
        const end = Math.min(res.meta.current_page * res.meta.per_page, res.meta.total);
        setRangeStart(start);
        setRangeEnd(end);
      }
    } catch {
      // Error handled by admin client (401 redirect)
    } finally {
      setLoading(false);
    }
  }, [page, search, perPage]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/case-statistics", deleteTarget.id);
      setDeleteTarget(null);
      fetchItems();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const result = await syncCaseStatistics(syncMonth, syncYear);
      toast.success(
        `${result.synced} data berhasil disinkronisasi untuk ${result.period}`,
      );
      setSyncOpen(false);
      fetchItems();
    } catch {
      toast.error("Gagal menyinkronkan data dari SIPP");
    } finally {
      setSyncing(false);
    }
  };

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
                    {item.perkara_masuk?.toLocaleString("id-ID") ?? 0}
                  </TableCell>
                  <TableCell className="text-right">
                    {item.putus?.toLocaleString("id-ID") ?? 0}
                  </TableCell>
                  <TableCell className="text-right">
                    {item.sisa?.toLocaleString("id-ID") ?? 0}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(item.created_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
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

      {/* Sync dialog */}
      <Dialog open={syncOpen} onOpenChange={(open) => setSyncOpen(open)}>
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
                value={syncMonth}
                onChange={(e) => setSyncMonth(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                {[
                  { v: "01", n: "Januari" }, { v: "02", n: "Februari" },
                  { v: "03", n: "Maret" }, { v: "04", n: "April" },
                  { v: "05", n: "Mei" }, { v: "06", n: "Juni" },
                  { v: "07", n: "Juli" }, { v: "08", n: "Agustus" },
                  { v: "09", n: "September" }, { v: "10", n: "Oktober" },
                  { v: "11", n: "November" }, { v: "12", n: "Desember" },
                ].map(({ v, n }) => (
                  <option key={v} value={v}>{n}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 space-y-1.5">
              <label htmlFor="sync-year" className="text-sm font-medium">Tahun</label>
              <select
                id="sync-year"
                value={syncYear}
                onChange={(e) => setSyncYear(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                {Array.from({ length: new Date().getFullYear() - 2011 }, (_, i) => {
                  const y = new Date().getFullYear() - i;
                  return <option key={y} value={String(y)}>{y}</option>;
                })}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSyncOpen(false)} disabled={syncing}>
              Batal
            </Button>
            <Button onClick={handleSync} disabled={syncing}>
              {syncing ? "Menyinkronkan..." : "Sinkronkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Statistik</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus statistik &ldquo;{deleteTarget?.case_type}&rdquo;?
              Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Menghapus..." : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
