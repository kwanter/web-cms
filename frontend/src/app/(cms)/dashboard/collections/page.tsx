import { CollectionGrid } from "@/components/cms/collection-grid";
import { listCollections } from "@/lib/cms-admin-client";
import type { AdminPaginatedResponse } from "@/lib/cms-admin-types";

export const dynamic = "force-dynamic";

type CollectionSearchParams = {
  page?: string;
  search?: string;
};

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: CollectionSearchParams;
}) {
  const page = searchParams.page ? parseInt(searchParams.page) : 1;
  const search = searchParams.search;

  const collectionsResult = await listCollections({ page, per_page: 20, search });

  return (
    <div className="collections-page space-y-6">
      <div className="page-header">
        <h1 className="text-3xl font-bold">Koleksi</h1>
        <p className="text-muted-foreground">Kelola koleksi file media</p>
      </div>

      <CollectionGrid
        collections={collectionsResult}
        currentPage={page}
        search={search}
      />
    </div>
  );
}
