import { RelaasScreen } from "@/components/public-pages";
import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";

export default async function RelaasPage() {
  const posts = await getPosts("relaas");

  return (
    <RelaasScreen
      data={mapListingScreenData(posts.data, {
        breadcrumb: "Beranda / Relaas",
        title: "Relaas panggilan sidang",
        description: "Daftar relaas aktif yang dipublikasikan melalui backend CMS.",
        prefix: "/relaas",
        featuredLabel: "Relaas terbaru",
      })}
    />
  );
}
