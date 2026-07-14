import { notFound } from "next/navigation";

import { StaticPageScreen } from "@/components/public-pages";
import { getPage } from "@/lib/cms-client";
import { mapStaticPageScreenData } from "@/lib/cms-mappers";

/**
 * On-demand ISR: do not prerender any slugs at build time. The first successful
 * request creates the Full Route Cache entry; later failures retain it. Default
 * dynamicParams=true allows unknown slugs. Revalidation inherits the public
 * layout interval (60s).
 */
export function generateStaticParams() {
  return [];
}

export default async function StaticTemplatePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await getPage(slug);

  if (!page) {
    notFound();
  }

  return <StaticPageScreen data={mapStaticPageScreenData(page)} />;
}
