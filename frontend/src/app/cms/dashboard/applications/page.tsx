"use client";

import Link from "next/link";
import { Suspense } from "react";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { useResourceActions } from "@/hooks/use-resource-actions";
import { adminList } from "@/lib/cms-admin-client";

import type { AdminApplication, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function ApplicationsPage() {
  return (
    <Suspense>
      <ApplicationsContent />
    </Suspense>
  );
}

function ApplicationsContent() {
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
  } = usePaginatedList<AdminApplication>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminApplication>>("admin/applications", {
        page: params.page,
        search: params.search || undefined,
      }, signal),
  });
  const actions = useResourceActions<AdminApplication>({ basePath: "admin/applications", refetch });
  const total = meta.total;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Aplikasi</h1>
          <p className="text-sm text-muted-foreground">
            {total} aplikasi total
          </p>
        </div>
        <Link href="/cms/dashboard/applications/new">
          <Button>+ Tambah Aplikasi</Button>
        </Link>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3">
        <Input
          placeholder="Cari nama aplikasi..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat aplikasi: {error}
        </div>
      )}

      {/* Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[30%]">Nama</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Lokasi</TableHead>
              <TableHead>Status</TableHead>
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
                  Tidak ada aplikasi ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link
                      href={`/cms/dashboard/applications/${item.id}/edit`}
                      className="font-medium hover:underline"
                    >
                      {item.name}
                    </Link>
                    {item.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 whitespace-normal">
                        {item.description}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {item.category}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {item.location}
                  </TableCell>
                  <TableCell>
                    <Badge variant={item.is_active ? "default" : "secondary"}>
                      {item.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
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
                          <Link href={`/cms/dashboard/applications/${item.id}/edit`}>
                            Edit
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => actions.requestDelete(item)}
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
      <ResourceDeleteDialog
        open={!!actions.deleteTarget}
        title="Hapus Aplikasi"
        description={
          <>
            Apakah Anda yakin ingin menghapus &ldquo;{actions.deleteTarget?.name}&rdquo;?
            Tindakan ini tidak dapat dibatalkan.
          </>
        }
        deleting={actions.deleting}
        onCancel={actions.cancelDelete}
        onConfirm={actions.confirmDelete}
      />
    </div>
  );
}
