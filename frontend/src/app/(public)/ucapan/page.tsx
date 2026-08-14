import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Ucapan",
  "Kumpulan ucapan terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function UcapanPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("ucapan", pageNum);

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Ucapan",
        title: "Ucapan dan sambutan",
        description:
          "Kumpulan ucapan dan sambutan resmi dari PN Tanah Grogot.",
        prefix: "/ucapan",
        featuredLabel: "Ucapan unggulan",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
