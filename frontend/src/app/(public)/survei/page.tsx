import { SurveyScreen } from "@/components/public-pages";
import { getLatestSurveys } from "@/lib/cms-client";
import { mapSurveyScreenData } from "@/lib/cms-mappers";

export default async function SurveyPage() {
  const surveys = await getLatestSurveys();

  return <SurveyScreen data={mapSurveyScreenData(surveys)} />;
}
