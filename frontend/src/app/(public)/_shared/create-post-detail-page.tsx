import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getHomepage, getPost, getPosts } from "@/lib/cms-client";
import { mapHeroSection, mapPostDetailScreenData, mapSurveySidebar } from "@/lib/cms-mappers";
import { extractRecordLinks, extractVisitorStats } from "@/lib/public-supporting";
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
    const routeCategory = pathPrefix.replace(/^\/+/, "") || undefined;
    const [post, postsFeed, homepage] = await Promise.all([
      getPost(slug),
      getPosts(routeCategory),
      getHomepage(),
    ]);

    if (!post) {
      notFound();
    }

    const postCategory = post.post?.type_category ?? undefined;
    const latestPostsFeed =
      postCategory && postCategory !== routeCategory
        ? await getPosts(postCategory)
        : postsFeed;

    const surveySidebar = mapSurveySidebar(homepage);

    // SK-127 frame continuity: the banner + service grid the home screen
    // shows travel with berita/pengumuman details, computed locally from the
    // homepage payload already fetched above (no new requests, no wire-type
    // changes). Null homepage falls back to the mapper defaults, matching
    // the home screen's own fallbacks.
    const homeFrame = mapHeroSection(homepage, { applicationSlideLimit: "all" });

    return (
      <NewsDetailScreen
        frame={{
          bannerImage: homeFrame.heroImage,
          services: homeFrame.applicationSlides,
          // SK-127 supporting sidebar: every value comes from the homepage
          // payload already fetched above — view-only, no wire-type changes.
          supporting: {
            settings: homepage?.settings,
            officialLinks: extractRecordLinks(homepage?.settings, "sidebar_links"),
            socialLinks: extractRecordLinks(homepage?.settings, "social_links"),
            visitorStats: extractVisitorStats(homepage?.visitor_stats),
          },
        }}
        data={mapPostDetailScreenData(post, {
          sidebar: {
            latestPosts: latestPostsFeed.data,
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
