import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { AchievementScreen } from "@/components/public-pages";

export default async function AchievementPage() {
  const posts = await getPosts("prestasi");

  return (
    <AchievementScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Prestasi",
        title: "Prestasi unggulan + visual sertifikat",
        description: "Prestasi institusi dan dokumentasi penghargaan dari backend CMS.",
        prefix: "/berita",
        featuredLabel: "Prestasi unggulan",
      })}
    />
  );
}
