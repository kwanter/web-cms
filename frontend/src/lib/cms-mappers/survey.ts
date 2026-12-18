import type { ApiSurvey, ChartDatum, StatItem, SurveyScreenData } from "@/lib/cms-types";

export function surveyLabel(type: string): string {
  const code = type.toUpperCase();
  return code === "IPK" ? "IPAK" : code;
}

export function mapSurveyScreenData(
  surveys: Record<string, ApiSurvey>,
): SurveyScreenData {
  const kpis: StatItem[] = Object.values(surveys).map((survey) => ({
    label: surveyLabel(survey.survey_type),
    value: survey.score === null ? "-" : String(survey.score),
    helper: survey.period,
  }));
  const chartPoints: ChartDatum[] = Object.values(surveys).map((survey) => ({
    label: surveyLabel(survey.survey_type),
    value: Number(survey.score ?? 0),
    helper: survey.period,
  }));

  return {
    breadcrumb: "Survei",
    title: "Hasil survei kepuasan",
    description: "Nilai survei terbaru dari backend publik.",
    kpis,
    chartPoints,
    details: [],
  };
}
