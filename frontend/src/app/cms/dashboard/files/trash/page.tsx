"use client";

import { useState, useEffect } from "react";

import { TrashHeader } from "@/components/cms/trash-header";
import { TrashGrid } from "@/components/cms/trash-grid";
import { getTrashedMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";
import type { AdminMediaFile, AdminMediaFileStats, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export default function TrashPage() {
  const [trashResult, setTrashResult] = useState<AdminPaginatedResponse<AdminMediaFile> | null>(null);
  const [stats, setStats] = useState<AdminMediaFileStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getTrashedMediaFiles({ page: 1, per_page: 24 }),
      getMediaFileStats().catch(() => null),
    ])
      .then(([trash, s]) => {
        setTrashResult(trash);
        setStats(s as AdminMediaFileStats | null);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-6 space-y-6"><p>Memuat...</p></div>;
  }

  if (!trashResult) {
    return (
      <div className="p-6 space-y-6">
        <TrashHeader stats={null} />
        <p>Gagal memuat sampah.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <TrashHeader stats={stats} />
      <TrashGrid
        files={trashResult}
        currentPage={1}
        currentType={undefined}
        currentSearch={undefined}
      />
    </div>
  );
}
