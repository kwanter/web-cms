import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Artikel",
  "Kumpulan artikel terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function ArtikelPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("artikel", pageNum);

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Artikel",
        title: "Artikel",
        description: "Kumpulan artikel dan tulisan dari PN Tanah Grogot.",
        prefix: "/artikel",
        featuredLabel: "Artikel unggulan",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
