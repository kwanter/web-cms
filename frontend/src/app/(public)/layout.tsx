import { PublicChrome } from "@/components/public-chrome";
import { getHomepage, getNavigation } from "@/lib/cms-client";
import { mapChromeViewModel } from "@/lib/cms-mappers";

/**
 * Default ISR interval for the public route group. Statically analyzable
 * literal so Next can register Full Route Cache revalidation. Child routes may
 * lower the interval (/status uses 30). Dynamic search/schedule/preview routes
 * opt out explicitly and are not made static merely by inheriting this default.
 */
export const revalidate = 60;

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Homepage and navigation are REQUIRED resources. Authentication failures
  // (401) and required-resource failures (404/429/5xx/transport) THROW here —
  // they are never converted into a maintenance redirect. During a release
  // build this makes a 401 fail `next build`; during ISR it makes
  // regeneration fail so Next retains the prior successful page. With no prior
  // render, the public error boundary is the honest result.
  //
  // Maintenance redirects are driven only by the advisory health probe in
  // middleware (proxy.ts), which fails open on uncertainty.
  const [homepage, navigation] = await Promise.all([getHomepage(), getNavigation()]);
  const chrome = mapChromeViewModel(homepage, navigation);

  return <PublicChrome {...chrome}>{children}</PublicChrome>;
}
