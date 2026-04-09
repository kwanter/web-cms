import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { HomeScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";

export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return <HomeScreen data={homeData} scheduleWidget={<JadwalSidangWidget />} />;
}