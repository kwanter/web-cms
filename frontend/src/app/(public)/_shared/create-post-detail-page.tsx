import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getHomepage, getPost, getPosts } from "@/lib/cms-client";
import { mapPostDetailScreenData, mapSurveySidebar } from "@/lib/cms-mappers";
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
    // getPost is request-cached (generateMetadata + body share one fetch);
    // homepage/posts feed the detail sidebar (Pengumuman/Survei/Berita
    // Terbaru) and reuse the 60s backend + ISR cache like every public read.
    const [post, postsFeed, homepage] = await Promise.all([
      getPost(slug),
      getPosts(),
      getHomepage(),
    ]);

    if (!post) {
      notFound();
    }

    const surveySidebar = mapSurveySidebar(homepage);

    return (
      <NewsDetailScreen
        data={mapPostDetailScreenData(post, {
          sidebar: {
            latestPosts: postsFeed.data,
            surveyItems: surveySidebar.items,
            surveyFormUrl: surveySidebar.formUrl,
          },
        })}
      />
    );
  }

  return {
    default: DetailPage,
    generateMetadata,
    generateStaticParams: () => [],
  };
}
