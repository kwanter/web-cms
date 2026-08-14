"use client";

import { Suspense, useState } from "react";

import { FileGrid } from "@/components/cms/file-grid";
import { FileHeader } from "@/components/cms/file-header";
import { CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { usePaginatedList } from "@/hooks/use-paginated-list";
import { listMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";

import type { AdminMediaFile, AdminMediaFileStats } from "@/lib/cms-admin-types";

export default function FilesPage() {
  return (
    <Suspense>
      <FilesContent />
    </Suspense>
  );
}

function FilesContent() {
  const [refetchKey, setRefetchKey] = useState(0);

  // FileGrid writes page/type/search into the URL; the hook reads them back.
  const { data: files, meta, loading, error, refetch, page, search, filters } =
    usePaginatedList<AdminMediaFile>({
      fetcher: (params, signal) =>
        listMediaFiles({
          page: Number(params.page) || 1,
          per_page: 24,
          type: (params.type || undefined) as
            | "image"
            | "video"
            | "pdf"
            | "document"
            | undefined,
          search: typeof params.search === "string" ? params.search : undefined,
          signal,
        }),
    });
  const currentType = filters.type;
  const currentSearch = search;

  const { data: stats } = useAdminResource<AdminMediaFileStats | null>(
    () => getMediaFileStats().catch(() => null),
    [refetchKey],
  );

  const handleActionComplete = () => {
    setRefetchKey((k) => k + 1);
    refetch();
  };

  if (loading && files.length === 0) {
    return (
      <div className="space-y-6">
        <FileHeader stats={stats} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-[200px] lg:w-[280px]" />
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-9 w-20 rounded-md" />
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 24 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden"
            >
              <Skeleton className="aspect-square rounded-t-lg" />
              <CardFooter className="p-3 space-y-1.5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </CardFooter>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FileHeader stats={stats} />
      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">
          Gagal memuat berkas: {error}
        </div>
      )}
      <FileGrid
        key={`${refetchKey}-${page}-${currentType ?? ""}-${currentSearch ?? ""}`}
        files={{ data: files, meta }}
        currentPage={page}
        currentType={currentType}
        currentSearch={currentSearch}
        onActionComplete={handleActionComplete}
      />
    </div>
  );
}
