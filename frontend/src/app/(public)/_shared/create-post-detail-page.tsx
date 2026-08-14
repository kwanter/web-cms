import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getPost } from "@/lib/cms-client";
import { mapPostDetailScreenData } from "@/lib/cms-mappers";
import { buildPostMetadata } from "@/lib/seo";

import type { Metadata } from "next";

/**
 * On-demand ISR: do not prerender any slugs at build time. The first successful
 * request creates the Full Route Cache entry; later failures retain it. Default
 * dynamicParams=true allows unknown slugs. Revalidation inherits the public
 * layout interval (60s).
 */
export function createPostDetailPage(pathPrefix: string) {
  async function generateMetadata({
    params,
  }: {
    params: Promise<{ slug: string }>;
  }): Promise<Metadata> {
    const { slug } = await params;
    const detail = await getPost(slug);
    return buildPostMetadata(detail?.post, { path: `${pathPrefix}/${slug}` });
  }

  async function DetailPage({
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

  return {
    default: DetailPage,
    generateMetadata,
    generateStaticParams: () => [],
  };
}
