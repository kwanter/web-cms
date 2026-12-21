import { notFound } from "next/navigation";

import { NewsDetailScreen } from "@/components/public-pages";
import { getHomepage, getPost, getPosts } from "@/lib/cms-client";
import { mapHeroSection, mapPostDetailScreenData, mapSurveySidebar } from "@/lib/cms-mappers";
import { ApiServerError, ApiTransportError } from "@/lib/cms-transport";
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
  const routeCategory = pathPrefix.replace(/^\/+/, "") || undefined;

  async function readPost(slug: string) {
    try {
      return await getPost(slug);
    } catch (error) {
      const timedOut =
        (error instanceof ApiTransportError && error.code === "ETIMEDOUT") ||
        (error instanceof ApiServerError && error.status === 522);
      if (!timedOut || !routeCategory) throw error;

      // Reuse the sidebar's request-cached public feed on a cold detail miss.
      // Keep this recovery outside the detail cache so the next read retries it.
      const { data, detailFreshUntil } = await getPosts(routeCategory);
      const now = Date.now();
      if (!detailFreshUntil || detailFreshUntil <= now) throw error;

      const published = data.filter(
        (item) =>
          item.type_category === routeCategory &&
          item.post_type === "post" &&
          item.status === "published" &&
          item.deleted_at === null &&
          (item.published_at === null || Date.parse(item.published_at) <= now),
      );
      const post = published.find((item) => item.slug === slug);
      if (!post?.content?.trim()) throw error;
      return { post, related: published.filter((item) => item.id !== post.id).slice(0, 3) };
    }
  }

  async function generateMetadata({
    params,
  }: {
    params: Promise<{ slug: string }>;
  }): Promise<Metadata> {
    const { slug } = await params;
    const detail = await readPost(slug);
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
      readPost(slug),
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
