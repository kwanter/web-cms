import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { ProcurementScreen } from "@/components/public-pages";

export default async function ProcurementPage() {
  const posts = await getPosts("lelang");

  return (
    <ProcurementScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Lelang",
        title: "Lelang aktif",
        description: "Ringkasan status pengadaan dan arsip lelang dari backend CMS.",
        prefix: "/berita",
        featuredLabel: "Lelang terbaru",
      })}
    />
  );
}
