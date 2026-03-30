import { HomeScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";

export default async function StickyMenuPreviewPage() {
  const homepage = await getHomepage();

  return <HomeScreen data={mapHomeScreenData(homepage)} forceStickyPreview />;
}
