"use client";

import { useState, useEffect, useCallback } from "react";

import { FileGrid } from "@/components/cms/file-grid";
import { FileHeader } from "@/components/cms/file-header";
import { CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { listMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";

import type { AdminMediaFile, AdminMediaFileStats } from "@/lib/cms-admin-types";

export default function FilesPage() {
  const [filesResult, setFilesResult] = useState<{
    data: AdminMediaFile[];
    meta: { current_page: number; last_page: number; total: number };
  } | null>(null);
  const [stats, setStats] = useState<AdminMediaFileStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refetchKey, setRefetchKey] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [files, s] = await Promise.all([
        listMediaFiles({ page: 1, per_page: 24 }),
        getMediaFileStats().catch(() => null),
      ]);
      setFilesResult(files as typeof filesResult);
      setStats(s as AdminMediaFileStats | null);
    } catch {
      // handled by null state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refetchKey]);

  const handleActionComplete = () => {
    setRefetchKey((k) => k + 1);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <FileHeader stats={null} />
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

  if (!filesResult) {
    return (
      <div className="space-y-6">
        <FileHeader stats={null} />
        <p className="text-muted-foreground text-sm">Gagal memuat berkas.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FileHeader stats={stats} />
      <FileGrid
        key={refetchKey}
        files={filesResult}
        currentPage={1}
        currentType={undefined}
        currentSearch={undefined}
        onActionComplete={handleActionComplete}
      />
    </div>
  );
}
