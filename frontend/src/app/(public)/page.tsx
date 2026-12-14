import { HomeScreen } from "@/components/public/home-screen";
import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";
import { extractRecordLinks, extractVisitorStats } from "@/lib/public-supporting";
import { SITE_NAME, buildListingMetadata } from "@/lib/seo";
import { currentStatisticsPeriod } from "@/lib/statistics-period";

export const metadata = buildListingMetadata(
  SITE_NAME,
  "Portal resmi Pengadilan Negeri Tanah Grogot — berita, pengumuman, layanan, dan informasi persidangan.",
);

export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return (
    <HomeScreen
      data={homeData}
      statisticsPeriod={currentStatisticsPeriod()}
      supporting={{
        officialLinks: extractRecordLinks(homepage?.settings, "sidebar_links"),
        socialLinks: extractRecordLinks(homepage?.settings, "social_links"),
        visitorStats: extractVisitorStats(homepage?.visitor_stats),
      }}
    />
  );
}
