import { TrashHeader } from "@/components/cms/trash-header";
import { TrashGrid } from "@/components/cms/trash-grid";
import { getTrashedMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";

export const dynamic = "force-dynamic";

type TrashSearchParams = {
  page?: string;
  type?: string;
  search?: string;
};

export default async function TrashPage({
  searchParams,
}: {
  searchParams: TrashSearchParams;
}) {
  const page = searchParams.page ? parseInt(searchParams.page) : 1;
  const type = searchParams.type;
  const search = searchParams.search;

  const [trashResult, statsResult] = await Promise.all([
    getTrashedMediaFiles({ page, per_page: 24, type, search }),
    getMediaFileStats().catch(() => null),
  ]);

  return (
    <div className="p-6 space-y-6">
      <TrashHeader stats={statsResult} />
      <TrashGrid
        files={trashResult}
        currentPage={page}
        currentType={type}
        currentSearch={search}
      />
    </div>
  );
}
