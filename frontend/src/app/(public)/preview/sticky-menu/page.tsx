import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";
import { HomeScreen } from "@/components/public-pages";

export default async function StickyMenuPreviewPage() {
  const homepage = await getHomepage();

  return <HomeScreen data={mapHomeScreenData(homepage)} forceStickyPreview />;
}
