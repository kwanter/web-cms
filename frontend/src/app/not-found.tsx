import { getHomepage, getNavigation } from "@/lib/cms-client";
import { mapChromeViewModel } from "@/lib/cms-mappers";
import { PublicChrome } from "@/components/public-chrome";
import { NotFoundScreen } from "@/components/public-pages";

export default async function NotFound() {
  const [homepage, navigation] = await Promise.all([getHomepage(), getNavigation()]);
  const chrome = mapChromeViewModel(homepage, navigation);

  return (
    <PublicChrome {...chrome}>
      <NotFoundScreen />
    </PublicChrome>
  );
}
