import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function LiputanPage() {
  const posts = await getPosts("liputan");

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Liputan",
        title: "Liputan media",
        description: "Liputan media dan dokumentasi kegiatan PN Tanah Grogot.",
        prefix: "/liputan",
        featuredLabel: "Liputan unggulan",
      })}
    />
  );
}
