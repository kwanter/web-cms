import { notFound } from "next/navigation";

import { StaticPageScreen } from "@/components/public-pages";
import { getPage } from "@/lib/cms-client";
import { mapStaticPageScreenData } from "@/lib/cms-mappers";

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
