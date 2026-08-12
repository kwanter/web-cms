import { MaklumatScreen } from "@/components/public-pages";
import { getChrome } from "@/lib/cms-client";
import { mapChromeViewModel, mapMaklumatScreenData } from "@/lib/cms-mappers";

export default async function MaklumatPage() {
  const chromeData = await getChrome();
  const settings = mapChromeViewModel(chromeData, { header: [], footer: [] }).settings;

  return <MaklumatScreen data={mapMaklumatScreenData(settings)} />;
}
