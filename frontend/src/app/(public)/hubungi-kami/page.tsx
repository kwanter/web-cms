import { ContactScreen } from "@/components/public-pages";
import { getChrome } from "@/lib/cms-client";
import { mapChromeViewModel, mapContactScreenData } from "@/lib/cms-mappers";

export default async function ContactPage() {
  const chromeData = await getChrome();
  const settings = mapChromeViewModel(chromeData, { header: [], footer: [] }).settings;

  return <ContactScreen data={mapContactScreenData(settings)} />;
}
