import { RelaasScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";


export const metadata = buildListingMetadata("Relaas",
  "Kumpulan relaas terbaru dari Pengadilan Negeri Tanah Grogot.");

export default async function RelaasPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);
  const posts = await getPosts("relaas", pageNum);

  return (
    <RelaasScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Relaas",
        title: "Relaas panggilan sidang",
        description: undefined,
        prefix: "/relaas",
        featuredLabel: "Relaas terbaru",
        pagination: {
          currentPage: posts.current_page,
          lastPage: posts.last_page,
        },
      })}
    />
  );
}
