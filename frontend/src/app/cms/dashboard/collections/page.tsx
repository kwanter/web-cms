"use client";

import { CollectionGrid } from "@/components/cms/collection-grid";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { listCollections } from "@/lib/cms-admin-client";

import type { AdminCollection, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function CollectionsPage() {
  const { data: collectionsResult, loading } = useAdminResource<AdminPaginatedResponse<AdminCollection>>(
    () => listCollections({ page: 1, per_page: 20 }),
    [],
  );

  if (loading) {
    return (
      <div className="collections-page space-y-6">
        <div className="page-header">
          <h1 className="text-3xl font-bold">Koleksi</h1>
          <p className="text-muted-foreground">Kelola koleksi file media</p>
        </div>
        <p>Memuat...</p>
      </div>
    );
  }

  if (!collectionsResult) {
    return (
      <div className="collections-page space-y-6">
        <div className="page-header">
          <h1 className="text-3xl font-bold">Koleksi</h1>
          <p className="text-muted-foreground">Kelola koleksi file media</p>
        </div>
        <p>Gagal memuat koleksi.</p>
      </div>
    );
  }

  return (
    <div className="collections-page space-y-6">
      <div className="page-header">
        <h1 className="text-3xl font-bold">Koleksi</h1>
        <p className="text-muted-foreground">Kelola koleksi file media</p>
      </div>

      <CollectionGrid
        collections={collectionsResult}
        currentPage={1}
        search={undefined}
      />
    </div>
  );
}
