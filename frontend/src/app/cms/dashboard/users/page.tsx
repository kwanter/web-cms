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
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { useResourceActions } from "@/hooks/use-resource-actions";
import { adminList } from "@/lib/cms-admin-client";

import type { AdminUser, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function UsersPage() {
  return (
    <Suspense>
      <UsersContent />
    </Suspense>
  );
}

function UsersContent() {
  const {
    data: users,
    meta,
    loading,
    error,
    refetch,
    page,
    search,
    setPage,
    setSearch,
  } = usePaginatedList<AdminUser>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminUser>>("admin/users", {
        page: params.page,
        search: params.search || undefined,
      }, signal),
  });
  const actions = useResourceActions<AdminUser>({ basePath: "admin/users", refetch });
  const total = meta.total;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pengguna</h1>
          <p className="text-sm text-muted-foreground">{total} pengguna</p>
        </div>
        <Link href="/cms/dashboard/users/new">
          <Button>+ Tambah Pengguna</Button>
        </Link>
      </div>

      <Input
        placeholder="Cari nama atau NIP..."
        value={search}
        onChange={(e) => { setSearch(e.target.value); }}
        className="max-w-xs"
      />

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat pengguna: {error}
        </div>
      )}

      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>NIP</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Login Terakhir</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6} className="h-12 text-muted-foreground">Memuat...</TableCell>
                </TableRow>
              ))
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Tidak ada pengguna ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <Link href={`/cms/dashboard/users/${user.id}/edit`} className="font-medium hover:underline">
                      {user.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{user.nip}</TableCell>
                  <TableCell>
                    <Badge variant={user.role === "admin_it" ? "default" : "secondary"}>
                      {user.role === "admin_it" ? "Admin IT" : "Staff Humas"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.is_active ? "default" : "secondary"}>
                      {user.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {user.last_login_at
                      ? new Date(user.last_login_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                      : "Belum pernah"}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">...</Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/cms/dashboard/users/${user.id}/edit`}>Edit</Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => actions.requestDelete(user)}>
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

      <Pagination
        currentPage={page}
        totalPages={meta.last_page}
        onPageChange={setPage}
      />

      <ResourceDeleteDialog
        open={!!actions.deleteTarget}
        title="Hapus Pengguna"
        description={
          <>Apakah Anda yakin ingin menghapus pengguna &ldquo;{actions.deleteTarget?.name}&rdquo;?</>
        }
        deleting={actions.deleting}
        onCancel={actions.cancelDelete}
        onConfirm={actions.confirmDelete}
      />
    </div>
  );
}
