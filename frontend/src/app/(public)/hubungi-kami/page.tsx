import { ContactScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapChromeViewModel, mapContactScreenData } from "@/lib/cms-mappers";

export default async function ContactPage() {
  const homepage = await getHomepage();
  const settings = mapChromeViewModel(homepage, { header: [], footer: [] }).settings;

  return <ContactScreen data={mapContactScreenData(settings)} />;
}
