"use client";

import { useState, useEffect, useCallback } from "react";

import { TrashGrid } from "@/components/cms/trash-grid";
import { TrashHeader } from "@/components/cms/trash-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getTrashedMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";

import type { AdminMediaFile, AdminMediaFileStats, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function TrashPage() {
  const [trashResult, setTrashResult] = useState<AdminPaginatedResponse<AdminMediaFile> | null>(null);
  const [stats, setStats] = useState<AdminMediaFileStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refetchKey, setRefetchKey] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [trash, s] = await Promise.all([
        getTrashedMediaFiles({ page: 1, per_page: 24 }),
        getMediaFileStats().catch(() => null),
      ]);
      setTrashResult(trash);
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
        <TrashHeader stats={null} />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden"
            >
              <Skeleton className="aspect-square rounded-t-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!trashResult) {
    return (
      <div className="space-y-6">
        <TrashHeader stats={null} />
        <p className="text-muted-foreground text-sm">Gagal memuat sampah.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TrashHeader stats={stats} />
      <TrashGrid
        key={refetchKey}
        files={trashResult}
        currentPage={1}
        currentType={undefined}
        currentSearch={undefined}
        onActionComplete={handleActionComplete}
      />
    </div>
  );
}
