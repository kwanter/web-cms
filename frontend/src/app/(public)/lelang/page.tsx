import { ProcurementScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Lelang",
  "Kumpulan lelang terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function ProcurementPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("lelang", pageNum);

  return (
    <ProcurementScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Lelang",
        title: "Lelang aktif",
        description: "Ringkasan status pengadaan dan arsip lelang dari backend CMS.",
        prefix: "/lelang",
        featuredLabel: "Lelang terbaru",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
