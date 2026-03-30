import { MaklumatScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapChromeViewModel, mapMaklumatScreenData } from "@/lib/cms-mappers";

export default async function MaklumatPage() {
  const homepage = await getHomepage();
  const settings = mapChromeViewModel(homepage, { header: [], footer: [] }).settings;

  return <MaklumatScreen data={mapMaklumatScreenData(settings)} />;
}
