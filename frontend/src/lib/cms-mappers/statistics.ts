import { categoryLabel, groupHighlightsByCaseType, mapCaseChartDatum } from "./shared";

import type {
  ApiCaseStatistic,
  ChartDatum,
  StatItem,
  StatisticsScreenData,
} from "@/lib/cms-types";

export function mapStatisticsScreenData(
  statistics: ApiCaseStatistic[],
): StatisticsScreenData {
  const groups = groupHighlightsByCaseType(statistics);
  const kpis: StatItem[] = [];
  for (const key of groups.keys) {
    const items = groups.stats[key] ?? [];
    const t = items.reduce(
      (acc, s) => ({
        masuk: acc.masuk + s.perkara_masuk,
        putus: acc.putus + s.putus,
        sisa: acc.sisa + s.sisa,
      }),
      { masuk: 0, putus: 0, sisa: 0 },
    );
    kpis.push(
      {
        label: `${categoryLabel(key)} — Masuk`,
        value: String(t.masuk),
        helper: "",
      },
      {
        label: `${categoryLabel(key)} — Putus`,
        value: String(t.putus),
        helper: "",
      },
    );
  }
  const chartPoints = statistics.map(mapCaseChartDatum);
  const details = statistics.map((item) => ({
    label: `${item.classification} (${categoryLabel(item.case_type)})`,
    value: `M:${item.perkara_masuk} P:${item.putus} Sisa:${item.sisa}`,
  }));

  return {
    breadcrumb: "Beranda / Statistik Perkara",
    title: "Statistik Perkara PN Tanah Grogot",
    description: "Data statistik perkara yang disinkronkan dari SIPP PN Tanah Grogot.",
    kpis,
    chartPoints,
    details,
    rawStats: statistics,
  };
}
