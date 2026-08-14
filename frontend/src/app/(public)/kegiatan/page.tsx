import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Kegiatan",
  "Kumpulan kegiatan terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function KegiatanPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("kegiatan", pageNum);

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Kegiatan",
        title: "Kegiatan pengadilan",
        description: undefined,
        prefix: "/kegiatan",
        featuredLabel: "Kegiatan unggulan",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
