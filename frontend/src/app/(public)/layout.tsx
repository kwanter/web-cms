import { redirect } from "next/navigation";

import { PublicChrome } from "@/components/public-chrome";
import { getHomepage, getNavigation, ApiAuthError } from "@/lib/cms-client";
import { mapChromeViewModel } from "@/lib/cms-mappers";

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let chrome;

  try {
    const [homepage, navigation] = await Promise.all([getHomepage(), getNavigation()]);
    chrome = mapChromeViewModel(homepage, navigation);
  } catch (error) {
    // If we get an ApiAuthError, redirect to maintenance page
    if (error instanceof ApiAuthError) {
      redirect("/maintenance");
    }
    // For other errors, re-throw so Next.js error boundary handles it
    throw error;
  }

  return <PublicChrome {...chrome}>{children}</PublicChrome>;
}