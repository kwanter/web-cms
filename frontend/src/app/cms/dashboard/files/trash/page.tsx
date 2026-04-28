"use client";

import { useState, useEffect, useCallback } from "react";

import { TrashGrid } from "@/components/cms/trash-grid";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getTrashedMediaFiles,
  getTrashedGalleryItems,
  getMediaFileStats,
} from "@/lib/cms-admin-client";

import type { TrashItemSource } from "@/components/cms/trash-card";


export default function TrashPage() {
  const [items, setItems] = useState<TrashItemSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [refetchKey, setRefetchKey] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [mediaTrash, galleryTrash] = await Promise.all([
        getTrashedMediaFiles({ page: 1, per_page: 48 }),
        getTrashedGalleryItems({ page: 1 }).catch(() => ({ data: [] })),
      ]);

      const combined: TrashItemSource[] = [
        ...(mediaTrash.data || []).map((f) => ({ type: "media_file" as const, data: f })),
        ...(galleryTrash.data || []).map((g) => ({ type: "gallery_item" as const, data: g })),
      ].sort((a, b) => {
        const aTime = a.data.deleted_at ? new Date(a.data.deleted_at).getTime() : 0;
        const bTime = b.data.deleted_at ? new Date(b.data.deleted_at).getTime() : 0;
        return bTime - aTime;
      });

      setItems(combined);
    } catch {
      // handled by empty state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refetchKey]);

  const handleRefresh = () => setRefetchKey((k) => k + 1);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Sampah</h1>
            <p className="text-sm text-muted-foreground">
              Item di sampah akan dihapus permanen setelah 30 hari
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sampah</h1>
          <p className="text-sm text-muted-foreground">
            {items.length > 0
              ? `${items.length} item di sampah — dihapus permanen setelah 30 hari`
              : "Sampah kosong"}
          </p>
        </div>
      </div>

      <TrashGrid items={items} onRefresh={handleRefresh} />
    </div>
  );
}
