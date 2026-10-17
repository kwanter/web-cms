"use client";

import { Suspense } from "react";

import { CollectionGrid } from "@/components/cms/collection-grid";
import { useAuth } from "@/hooks/use-auth";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { adminList } from "@/lib/cms-admin-client";

import type { AdminCollection, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function CollectionsPage() {
  return (
    <Suspense>
      <CollectionsContent />
    </Suspense>
  );
}

function CollectionsContent() {
  const { isAdminIt } = useAuth();
  const {
    data: collections,
    meta,
    loading,
    error,
    page,
    search,
    setPage,
    setSearch,
  } = usePaginatedList<AdminCollection>({
    fetcher: (params, signal) =>
      adminList<AdminPaginatedResponse<AdminCollection>>("admin/collections", {
        page: params.page,
        search: params.search || undefined,
      }, signal),
  });

  return (
    <div className="collections-page space-y-6">
      <div className="page-header">
        <h1 className="text-3xl font-bold">Koleksi</h1>
        <p className="text-muted-foreground">Kelola koleksi file media</p>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat koleksi: {error}
        </div>
      )}

      {loading ? (
        <p>Memuat...</p>
      ) : (
        <CollectionGrid
          collections={{ data: collections, meta }}
          currentPage={page}
          search={search}
          canManage={isAdminIt}
          onSearchChange={setSearch}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
