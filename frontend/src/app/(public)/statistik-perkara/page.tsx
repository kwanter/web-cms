import { getCaseStatistics } from "@/lib/cms-client";
import { mapStatisticsScreenData } from "@/lib/cms-mappers";
import { StatisticsScreen } from "@/components/public-pages";

export default async function StatisticsPage() {
  const statistics = await getCaseStatistics();

  return <StatisticsScreen data={mapStatisticsScreenData(statistics)} />;
}
