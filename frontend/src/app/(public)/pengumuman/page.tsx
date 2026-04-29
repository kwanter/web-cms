import { AnnouncementScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function AnnouncementPage() {
  const posts = await getPosts("pengumuman");

  return (
    <AnnouncementScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Pengumuman",
        title: "Pengumuman resmi",
        description: undefined,
        prefix: "/pengumuman",
        featuredLabel: "Pengumuman terbaru",
      })}
    />
  );
}
