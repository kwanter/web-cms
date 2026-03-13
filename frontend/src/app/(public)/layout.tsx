import { getHomepage, getNavigation } from "@/lib/cms-client";
import { mapChromeViewModel } from "@/lib/cms-mappers";
import { PublicChrome } from "@/components/public-chrome";

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [homepage, navigation] = await Promise.all([getHomepage(), getNavigation()]);
  const chrome = mapChromeViewModel(homepage, navigation);

  return <PublicChrome {...chrome}>{children}</PublicChrome>;
}
