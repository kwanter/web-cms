import { AnnouncementScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Pengumuman",
  "Kumpulan pengumuman terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function AnnouncementPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("pengumuman", pageNum);

  return (
    <AnnouncementScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Pengumuman",
        title: "Pengumuman resmi",
        description: undefined,
        prefix: "/pengumuman",
        featuredLabel: "Pengumuman terbaru",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
