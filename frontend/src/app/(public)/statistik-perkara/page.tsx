import { StatisticsScreen } from "@/components/public-pages";
import { getCaseStatistics } from "@/lib/cms-client";
import { mapStatisticsScreenData } from "@/lib/cms-mappers";

export default async function StatisticsPage() {
  const statistics = await getCaseStatistics();

  return <StatisticsScreen data={mapStatisticsScreenData(statistics)} />;
}
