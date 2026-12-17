"use client";

import { Copy, FileText, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AdminListShell } from "@/components/cms/admin-list-shell";
import { Pagination } from "@/components/cms/pagination";
import { ResourceDeleteDialog } from "@/components/cms/resource-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { useResourceActions } from "@/hooks/use-resource-actions";
import { adminList } from "@/lib/cms-admin-client";
import { toPlainText } from "@/lib/cms-mappers/text-utils";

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

  const actions = useResourceActions<AdminPost>({ basePath: "admin/pages", refetch });
  const statusFilter = filters.status ?? "";
  const isTrash = filters.trashed === "1";
  const total = meta.total;
  // Trash mode has its own empty reason — new pages never appear there.
  const emptyHint =
    search || statusFilter
      ? "Coba ubah filter pencarian"
      : isTrash
        ? "Halaman yang dihapus akan muncul di sini"
        : "Tambah halaman baru untuk memulai";

  return (
    <AdminListShell
      title="Halaman"
      countLabel={`${total} halaman total`}
      createHref="/cms/dashboard/pages/new"
      createLabel="Tambah Halaman"
      error={
        // The dialog renders its own failure; the banner sits behind the modal.
        actions.deleteTarget
          ? null
          : actions.error
            ? `Gagal memproses aksi: ${actions.error}`
            : error
              ? `Gagal memuat halaman: ${error}`
              : null
      }
      loading={loading}
      isEmpty={pages.length === 0}
      emptyTitle="Tidak ada halaman ditemukan"
      emptyHint={emptyHint}
      emptyIcon={FileText}
      columns={4}
      tableHead={
        <TableRow>
          <TableHead className="px-3">Judul</TableHead>
          <TableHead className="w-28 px-2">Status</TableHead>
          <TableHead className="w-32 px-2">Tanggal Terbit</TableHead>
          <TableHead className={isTrash && canRestore ? "w-32 px-2" : "w-12 px-2"} />
        </TableRow>
      }
      rows={pages.map((p) => {
        const plainExcerpt = toPlainText(p.excerpt);

        return (
          <TableRow key={p.id}>
            <TableCell className="max-w-0 whitespace-normal px-3 py-2 align-middle">
              {isTrash ? (
                <span title={p.title} className="block truncate text-sm font-medium leading-snug">
                  {p.title}
                </span>
              ) : (
                <Link
                  href={`/cms/dashboard/pages/${p.id}/edit`}
                  title={p.title}
                  className="block truncate text-sm font-medium leading-snug hover:underline"
                >
                  {p.title}
                </Link>
              )}
              {plainExcerpt && (
                <p className="mt-0.5 truncate text-xs text-muted-foreground" title={plainExcerpt}>
                  {plainExcerpt}
                </p>
              )}
            </TableCell>
            <TableCell className="px-2 py-2">
              <Badge variant={STATUS_VARIANT[p.status] ?? "secondary"} className="text-xs">
                {p.status}
              </Badge>
            </TableCell>
            <TableCell className="px-2 py-2 text-xs text-muted-foreground">
              {new Date((isTrash ? p.deleted_at : p.published_at ?? p.created_at) ?? "").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
            </TableCell>
            <TableCell className="px-2 py-2 text-right">
              {isTrash ? (
                canRestore ? (
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={actions.restoringIds.has(p.id)} onClick={() => actions.restore(p)}>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    {actions.restoringIds.has(p.id) ? "Memulihkan..." : "Pulihkan"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-7 px-2">...</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/cms/dashboard/pages/${p.id}/edit`}>Edit</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={actions.duplicatingIds.has(p.id)} onClick={() => actions.duplicate(p)}>
                      <Copy className="mr-2 h-4 w-4" />{actions.duplicatingIds.has(p.id) ? "Menyalin..." : "Duplikat"}
                    </DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive" onClick={() => actions.requestDelete(p)}>Hapus</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </TableCell>
          </TableRow>
        );
      })}
      cards={pages.map((p) => {
        const plainExcerpt = toPlainText(p.excerpt);

        return (
          <div key={p.id} className="border rounded-lg p-3 overflow-hidden hover:bg-muted/30 transition-colors">
            <div className="flex items-start justify-between gap-2">
              {isTrash ? (
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate" title={p.title}>{p.title}</p>
                  {plainExcerpt && <p className="text-xs text-muted-foreground mt-0.5 truncate" title={plainExcerpt}>{plainExcerpt}</p>}
                  <p className="text-xs text-muted-foreground mt-1">
                    {p.published_at
                      ? new Date(p.published_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                      : "Tanpa tanggal"}
                  </p>
                </div>
              ) : (
                <Link href={`/cms/dashboard/pages/${p.id}/edit`} className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate" title={p.title}>{p.title}</p>
                  {plainExcerpt && <p className="text-xs text-muted-foreground mt-0.5 truncate" title={plainExcerpt}>{plainExcerpt}</p>}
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
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={actions.restoringIds.has(p.id)} onClick={() => actions.restore(p)}>
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      {actions.restoringIds.has(p.id) ? "Memulihkan..." : "Pulihkan"}
                    </Button>
                  ) : null
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 px-2">···</Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/cms/dashboard/pages/${p.id}/edit`}>Edit</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={actions.duplicatingIds.has(p.id)} onClick={() => actions.duplicate(p)}>
                        <Copy className="mr-2 h-4 w-4" />{actions.duplicatingIds.has(p.id) ? "Menyalin..." : "Duplikat"}
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onClick={() => actions.requestDelete(p)}>Hapus</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
          </div>
        );
      })}
      filters={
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
      }
      pagination={
        <Pagination
          currentPage={page}
          totalPages={meta.last_page}
          onPageChange={setPage}
        />
      }
      overlay={
        <ResourceDeleteDialog
          open={!!actions.deleteTarget}
          title="Hapus Halaman"
          description={<>Apakah Anda yakin ingin menghapus &ldquo;{actions.deleteTarget?.title}&rdquo;? Konten dipindahkan ke Sampah dan dapat dipulihkan oleh Admin IT.</>}
          deleting={actions.deleting}
          error={actions.error}
          onCancel={actions.cancelDelete}
          onConfirm={actions.confirmDelete}
        />
      }
    />
  );
}
