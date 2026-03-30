import { NewsListingScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function NewsListingPage() {
  const posts = await getPosts("berita");

  return (
    <NewsListingScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Berita",
        title: "Berita terbaru pengadilan",
        description: "Arsip berita dan publikasi resmi yang ditarik dari backend.",
        prefix: "/berita",
        featuredLabel: "Berita unggulan",
      })}
    />
  );
}
