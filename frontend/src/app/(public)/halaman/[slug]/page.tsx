import { notFound } from "next/navigation";

import { StaticPageScreen } from "@/components/public-pages";
import { getPage } from "@/lib/cms-client";
import { mapStaticPageScreenData } from "@/lib/cms-mappers";
import { buildPostMetadata } from "@/lib/seo";

import type { Metadata } from "next";

/**
 * On-demand ISR: do not prerender any slugs at build time. The first successful
 * request creates the Full Route Cache entry; later failures retain it. Default
 * dynamicParams=true allows unknown slugs. Revalidation inherits the public
 * layout interval (60s).
 */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getPage(slug);
  return buildPostMetadata(detail?.page, { path: `/halaman/${slug}` });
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
