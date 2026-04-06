import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function UcapanPage() {
  const posts = await getPosts("ucapan");

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Ucapan",
        title: "Ucapan dan sambutan",
        description:
          "Kumpulan ucapan dan sambutan resmi dari PN Tanah Grogot.",
        prefix: "/ucapan",
        featuredLabel: "Ucapan unggulan",
      })}
    />
  );
}
