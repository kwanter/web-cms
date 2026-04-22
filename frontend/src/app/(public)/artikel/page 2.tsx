import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function ArtikelPage() {
  const posts = await getPosts("artikel");

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Artikel",
        title: "Artikel",
        description: "Kumpulan artikel dan tulisan dari PN Tanah Grogot.",
        prefix: "/artikel",
        featuredLabel: "Artikel unggulan",
      })}
    />
  );
}
