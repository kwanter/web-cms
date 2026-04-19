import { FileGrid } from "@/components/cms/file-grid";
import { FileHeader } from "@/components/cms/file-header";

import { listMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";
import type { AdminMediaFile, AdminMediaFileStats } from "@/lib/cms-admin-types";

export const dynamic = "force-dynamic";

type FileSearchParams = {
  page?: string;
  type?: string;
  search?: string;
};

export default async function FilesPage({
  searchParams,
}: {
  searchParams: FileSearchParams;
}) {
  const page = searchParams.page ? parseInt(searchParams.page) : 1;
  const type = searchParams.type as "image" | "video" | "pdf" | "document" | undefined;
  const search = searchParams.search;

  const [filesResult, statsResult] = await Promise.all([
    listMediaFiles({ page, per_page: 24, type, search }),
    getMediaFileStats().catch(() => null),
  ]);

  const stats = statsResult;

  return (
    <div className="file-manager">
      <FileHeader stats={stats} />

      <FileGrid
        files={filesResult}
        currentPage={page}
        currentType={type}
        currentSearch={search}
      />
    </div>
  );
}
