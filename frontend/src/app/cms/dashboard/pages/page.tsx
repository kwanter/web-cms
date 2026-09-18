"use client";

import { Copy, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { Suspense, useState } from "react";

import { Pagination } from "@/components/cms/pagination";
import { Badge } from "@/components/ui/badge";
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
import { useAuth } from "@/hooks/use-auth";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { adminList, adminDelete, adminDuplicate, adminRestore } from "@/lib/cms-admin-client";

import type { AdminPaginatedResponse, AdminPost } from "@/lib/cms-admin-types";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  published: "default",
  draft: "secondary",
  scheduled: "outline",
};

export default function PagesPage() {
  return (
    <Suspense>
      <PagesContent />
    </Suspense>
  );
}

function PagesContent() {
  const [deleteTarget, setDeleteTarget] = useState<AdminPost | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const { hasRole } = useAuth();
  const canRestore = hasRole("admin_it");

  const {
    data: pages,
    meta,
    loading,
    error,
    refetch,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setParams,
  } = usePaginatedList<AdminPost>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminPost>>("admin/pages", {
        page: params.page,
        search: params.search || undefined,
        status: params.status || undefined,
        trashed: params.trashed || undefined,
      }, signal),
  });
  const statusFilter = filters.status ?? "";
  const isTrash = filters.trashed === "1";
  const total = meta.total;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDelete("admin/pages", deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDeleting(false);
    }
  };

  const handleDuplicate = async (id: number) => {
    setDuplicatingId(id);
    try {
      await adminDuplicate("admin/pages", id);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleRestore = async (id: number) => {
    setRestoringId(id);
    try {
      await adminRestore("admin/pages", id);
      refetch();
    } catch {
      // Error handled by admin client
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Halaman</h1>
          <p className="text-sm text-muted-foreground">
            {total} halaman total
          </p>
        </div>
        <Link href="/cms/dashboard/pages/new">
          <Button>+ Tambah Halaman</Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <Input
          placeholder="Cari judul..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <div className="flex gap-1 flex-wrap">
          {["", "draft", "published", "scheduled"].map((s) => (
            <Button
              key={s}
              variant={!isTrash && statusFilter === s ? "default" : "outline"}
              size="sm"
              onClick={() => setParams({ trashed: undefined, status: s || undefined, page: undefined })}
            >
              {s || "Semua"}
            </Button>
          ))}
          <Button
            variant={isTrash ? "default" : "outline"}
            size="sm"
            onClick={() => setParams({ trashed: isTrash ? undefined : "1", status: undefined, page: undefined })}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Sampah
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat halaman: {error}
        </div>
      )}

      {/* Desktop table — hidden on mobile */}
      <div className="hidden md:block border rounded-lg">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50%]">Judul</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tanggal Terbit</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={4} className="h-12 text-muted-foreground">
                      Memuat...
                    </TableCell>
                  </TableRow>
                ))
              ) : pages.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    Tidak ada halaman ditemukan.
                  </TableCell>
                </TableRow>
              ) : (
                pages.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      {isTrash ? (
                        <span className="font-medium">{p.title}</span>
                      ) : (
                        <Link href={`/cms/dashboard/pages/${p.id}/edit`} className="font-medium hover:underline">
                          {p.title}
                        </Link>
                      )}
                      {p.excerpt && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{p.excerpt}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[p.status] ?? "secondary"}>{p.status}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date((isTrash ? p.deleted_at : p.published_at ?? p.created_at) ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                    </TableCell>
                    <TableCell>
                      {isTrash ? (
                        canRestore ? (
                          <Button size="sm" variant="outline" disabled={restoringId === p.id} onClick={() => handleRestore(p.id)}>
                            <RotateCcw className="mr-2 h-4 w-4" />
                            {restoringId === p.id ? "Memulihkan..." : "Pulihkan"}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">...</Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/cms/dashboard/pages/${p.id}/edit`}>Edit</Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={duplicatingId === p.id} onClick={() => handleDuplicate(p.id)}>
                              <Copy className="mr-2 h-4 w-4" />{duplicatingId === p.id ? "Menyalin..." : "Duplikat"}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(p)}>Hapus</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Mobile card grid */}
      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="border rounded-lg p-4">
              <div className="h-4 bg-muted rounded w-3/4 mb-2 animate-pulse" />
              <div className="h-3 bg-muted rounded w-1/3 animate-pulse" />
            </div>
          ))
        ) : pages.length === 0 ? (
          <div className="border rounded-lg p-8">
            <p className="text-center text-muted-foreground py-8">Tidak ada halaman ditemukan.</p>
          </div>
        ) : (
          pages.map((p) => (
            <div key={p.id} className="border rounded-lg p-4 hover:bg-muted/30 transition-colors">
              <div className="flex items-start justify-between gap-2">
                {isTrash ? (
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{p.title}</p>
                    {p.excerpt && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{p.excerpt}</p>}
                    <p className="text-xs text-muted-foreground mt-1">
                      {p.published_at
                        ? new Date(p.published_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                        : "Tanpa tanggal"}
                    </p>
                  </div>
                ) : (
                  <Link href={`/cms/dashboard/pages/${p.id}/edit`} className="flex-1 min-w-0">
                    <p className="font-medium truncate">{p.title}</p>
                    {p.excerpt && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{p.excerpt}</p>}
                    <p className="text-xs text-muted-foreground mt-1">
                      {p.published_at
                        ? new Date(p.published_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                        : "Tanpa tanggal"}
                    </p>
                  </Link>
                )}
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={STATUS_VARIANT[p.status] ?? "secondary"} className="text-xs">{p.status}</Badge>
                  {isTrash ? (
                    canRestore ? (
                      <Button size="sm" variant="outline" disabled={restoringId === p.id} onClick={() => handleRestore(p.id)}>
                        <RotateCcw className="mr-2 h-4 w-4" />
                        {restoringId === p.id ? "Memulihkan..." : "Pulihkan"}
                      </Button>
                    ) : null
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="px-2">···</Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/cms/dashboard/pages/${p.id}/edit`}>Edit</Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={duplicatingId === p.id} onClick={() => handleDuplicate(p.id)}>
                          <Copy className="mr-2 h-4 w-4" />{duplicatingId === p.id ? "Menyalin..." : "Duplikat"}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(p)}>Hapus</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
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
            <DialogTitle>Hapus Halaman</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus &ldquo;{deleteTarget?.title}&rdquo;? Konten dipindahkan ke Sampah dan dapat dipulihkan oleh Admin IT.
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
