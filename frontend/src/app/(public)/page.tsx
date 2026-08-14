import { HomeScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";
import { SITE_NAME, buildListingMetadata } from "@/lib/seo";

export const metadata = buildListingMetadata(
  SITE_NAME,
  "Portal resmi Pengadilan Negeri Tanah Grogot — berita, pengumuman, layanan, dan informasi persidangan.",
);

export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return <HomeScreen data={homeData} />;
}
