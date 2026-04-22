"use client";

import { useState, useEffect } from "react";
import { FileGrid } from "@/components/cms/file-grid";
import { FileHeader } from "@/components/cms/file-header";
import { listMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";
import type { AdminMediaFile, AdminMediaFileStats } from "@/lib/cms-admin-types";

export default function FilesPage() {
  const [filesResult, setFilesResult] = useState<{
    data: AdminMediaFile[];
    meta: { current_page: number; last_page: number; total: number };
  } | null>(null);
  const [stats, setStats] = useState<AdminMediaFileStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      listMediaFiles({ page: 1, per_page: 24 }),
      getMediaFileStats().catch(() => null),
    ])
      .then(([files, s]) => {
        setFilesResult(files as typeof filesResult);
        setStats(s as AdminMediaFileStats | null);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="file-manager"><p>Memuat...</p></div>;
  }

  if (!filesResult) {
    return (
      <div className="file-manager">
        <FileHeader stats={null} />
        <p>Gagal memuat berkas.</p>
      </div>
    );
  }

  return (
    <div className="file-manager">
      <FileHeader stats={stats} />
      <FileGrid
        files={filesResult}
        currentPage={1}
        currentType={undefined}
        currentSearch={undefined}
      />
    </div>
  );
}
