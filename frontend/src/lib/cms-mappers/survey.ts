import type { ApiSurvey, ChartDatum, StatItem, SurveyScreenData } from "@/lib/cms-types";

export function mapSurveyScreenData(
  surveys: Record<string, ApiSurvey>,
): SurveyScreenData {
  const kpis: StatItem[] = Object.values(surveys).map((survey) => ({
    label: survey.survey_type.toUpperCase(),
    value: survey.score === null ? "-" : String(survey.score),
    helper: survey.period,
  }));
  const chartPoints: ChartDatum[] = Object.values(surveys).map((survey) => ({
    label: survey.survey_type.toUpperCase(),
    value: Number(survey.score ?? 0),
    helper: survey.period,
  }));

  return {
    breadcrumb: "Beranda / Survei",
    title: "Hasil survei kepuasan",
    description: "Nilai survei terbaru dari backend publik.",
    kpis,
    chartPoints,
    details: [],
  };
}
