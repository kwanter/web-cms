import { getHomepage } from "@/lib/cms-client";
import { mapChromeViewModel, mapMaklumatScreenData } from "@/lib/cms-mappers";
import { MaklumatScreen } from "@/components/public-pages";

export default async function MaklumatPage() {
  const homepage = await getHomepage();
  const settings = mapChromeViewModel(homepage, { header: [], footer: [] }).settings;

  return <MaklumatScreen data={mapMaklumatScreenData(settings)} />;
}
