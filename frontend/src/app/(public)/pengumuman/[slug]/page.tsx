import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getPost } from "@/lib/cms-client";
import { mapPostDetailScreenData } from "@/lib/cms-mappers";

/**
 * On-demand ISR: do not prerender any slugs at build time. The first successful
 * request creates the Full Route Cache entry; later failures retain it. Default
 * dynamicParams=true allows unknown slugs. Revalidation inherits the public
 * layout interval (60s).
 */
export function generateStaticParams() {
  return [];
}

export default async function PengumumanDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPost(slug);

  if (!post) {
    notFound();
  }

  return <NewsDetailScreen data={mapPostDetailScreenData(post)} />;
}
