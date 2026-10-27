"use client";

import Link from "next/link";
import { Suspense } from "react";

import { Pagination } from "@/components/cms/pagination";
import { ResourceDeleteDialog } from "@/components/cms/resource-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

import type { AdminPaginatedResponse, AdminPersonnelProfile } from "@/lib/cms-admin-types";

export default function PersonnelProfilesPage() {
  return (
    <Suspense>
      <PersonnelProfilesContent />
    </Suspense>
  );
}

function PersonnelProfilesContent() {
  const {
    data: profiles,
    meta,
    loading,
    error,
    refetch,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setFilter,
  } = usePaginatedList<AdminPersonnelProfile>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminPersonnelProfile>>(
        "admin/personnel-profiles",
        {
          page: params.page,
          search: params.search || undefined,
          category: params.category || undefined,
          is_active: params.is_active || undefined,
        },
        signal,
      ),
  });
  const actions = useResourceActions<AdminPersonnelProfile>({
    basePath: "admin/personnel-profiles",
    refetch,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Role Model &amp; Agen Perubahan
          </h1>
          <p className="text-sm text-muted-foreground">
            {meta.total} profil total
          </p>
        </div>
        <Button asChild>
          <Link href="/cms/dashboard/personnel-profiles/new">Tambah Profil</Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Cari profil"
          placeholder="Cari nama profil..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="max-w-xs"
        />
        <select
          aria-label="Filter kategori"
          className="min-h-9 rounded-md border bg-background px-3 text-sm"
          value={filters.category ?? ""}
          onChange={(event) =>
            setFilter("category", event.target.value || undefined)
          }
        >
          <option value="">Semua kategori</option>
          <option value="role_model">Role Model</option>
          <option value="change_agent">Agen Perubahan</option>
        </select>
        <select
          aria-label="Filter status"
          className="min-h-9 rounded-md border bg-background px-3 text-sm"
          value={filters.is_active ?? ""}
          onChange={(event) =>
            setFilter("is_active", event.target.value || undefined)
          }
        >
          <option value="">Semua status</option>
          <option value="1">Aktif</option>
          <option value="0">Arsip</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-destructive/10 p-4 text-destructive"
        >
          <span>Gagal memuat profil: {error}</span>
          <Button type="button" variant="outline" onClick={refetch}>
            Coba lagi
          </Button>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Jabatan</TableHead>
              <TableHead>Periode</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Urutan</TableHead>
              <TableHead className="w-20">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-16 text-muted-foreground">
                  Memuat profil...
                </TableCell>
              </TableRow>
            ) : profiles.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="h-24 text-center text-muted-foreground"
                >
                  Tidak ada profil ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              profiles.map((profile) => (
                <TableRow key={profile.id}>
                  <TableCell>
                    <Link
                      href={`/cms/dashboard/personnel-profiles/${profile.id}/edit`}
                      className="font-medium hover:underline"
                      aria-label={`Edit ${profile.name}`}
                    >
                      {profile.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {profile.category === "role_model"
                      ? "Role Model"
                      : "Agen Perubahan"}
                  </TableCell>
                  <TableCell>{profile.position}</TableCell>
                  <TableCell>{profile.period}</TableCell>
                  <TableCell>
                    <Badge variant={profile.is_active ? "default" : "secondary"}>
                      {profile.is_active ? "Aktif" : "Arsip"}
                    </Badge>
                  </TableCell>
                  <TableCell>{profile.sort_order}</TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" className="mr-2" asChild>
                      <Link
                        href={`/cms/dashboard/personnel-profiles/${profile.id}/edit`}
                        aria-label={`Edit profil ${profile.name}`}
                      >
                        Edit
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      aria-label={`Hapus ${profile.name}`}
                      onClick={() => actions.requestDelete(profile)}
                    >
                      Hapus
                    </Button>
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
        title="Hapus Profil"
        description={
          <>
            Hapus profil &ldquo;{actions.deleteTarget?.name}&rdquo;? Tindakan ini
            tidak dapat dibatalkan.
          </>
        }
        deleting={actions.deleting}
        onCancel={actions.cancelDelete}
        onConfirm={actions.confirmDelete}
      />
    </div>
  );
}
