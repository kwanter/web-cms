"use client";

import Link from "next/link";
import { Suspense, useState } from "react";

import { Pagination } from "@/components/cms/pagination";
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
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { adminList, adminDelete } from "@/lib/cms-admin-client";

import type { AdminSurvey, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function SurveysPage() {
  return (
    <Suspense>
      <SurveysContent />
    </Suspense>
  );
}

function SurveysContent() {
  const [deleteTarget, setDeleteTarget] = useState<AdminSurvey | null>(null);
  const [deleting, setDeleting] = useState(false);

  const {
    data: items,
    meta,
    loading,
    error,
    refetch,
    page,
    search,
    setPage,
    setSearch,
  } = usePaginatedList<AdminSurvey>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminSurvey>>("admin/surveys", {
        page: params.page,
        search: params.search || undefined,
      }, signal),
  });
  const total = meta.total;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/surveys", deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Survei</h1>
          <p className="text-sm text-muted-foreground">
            {total} survei total
          </p>
        </div>
        <Link href="/cms/dashboard/surveys/new">
          <Button>+ Tambah Survei</Button>
        </Link>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3">
        <Input
          placeholder="Cari tipe survei..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
          className="max-w-xs"
        />
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat survei: {error}
        </div>
      )}

      {/* Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[20%]">Tipe</TableHead>
              <TableHead>Periode</TableHead>
              <TableHead>Skor</TableHead>
              <TableHead className="w-[35%]">Ringkasan</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6} className="h-12 text-muted-foreground">
                    Memuat...
                  </TableCell>
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Tidak ada survei ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link
                      href={`/cms/dashboard/surveys/${item.id}/edit`}
                      className="font-medium hover:underline"
                    >
                      {item.survey_type}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {item.period}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {item.score ?? "-"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {item.summary ?? "-"}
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
                          <Link href={`/cms/dashboard/surveys/${item.id}/edit`}>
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
      <Pagination
        currentPage={page}
        totalPages={meta.last_page}
        onPageChange={setPage}
      />

      {/* Delete confirmation dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Survei</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus survei &ldquo;{deleteTarget?.survey_type}&rdquo;?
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
