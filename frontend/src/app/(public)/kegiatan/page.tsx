import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function KegiatanPage() {
  const posts = await getPosts("kegiatan");

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Kegiatan",
        title: "Kegiatan pengadilan",
        description: "Dokumentasi kegiatan dan acara PN Tanah Grogot.",
        prefix: "/kegiatan",
        featuredLabel: "Kegiatan unggulan",
      })}
    />
  );
}
