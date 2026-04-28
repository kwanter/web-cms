"use client";

import { useState, useEffect } from "react";

import { CollectionGrid } from "@/components/cms/collection-grid";
import { listCollections } from "@/lib/cms-admin-client";

import type { AdminCollection, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function CollectionsPage() {
  const [collectionsResult, setCollectionsResult] = useState<AdminPaginatedResponse<AdminCollection> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listCollections({ page: 1, per_page: 20 })
      .then((result) => {
        setCollectionsResult(result);
      })
      .finally(() => setLoading(false));
  }, []);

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
