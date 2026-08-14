import { AchievementScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Prestasi",
  "Kumpulan prestasi terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function AchievementPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("prestasi", pageNum);

  return (
    <AchievementScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Prestasi",
        title: "Prestasi unggulan + visual sertifikat",
        description: undefined,
        prefix: "/prestasi",
        featuredLabel: "Prestasi unggulan",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
