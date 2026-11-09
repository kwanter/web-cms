import { redirect } from "next/navigation";

import { getHomepage, getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { clampPage, isPastLastPage, pageHref, parsePageParam } from "@/lib/public-page";
import { buildListingMetadata } from "@/lib/seo";

import type { ListingScreenData } from "@/lib/cms-types";
import type { Metadata } from "next";

function asTagline(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export interface PostListingConfig {
  category: string;
  basePath?: string;
  metadataTitle: string;
  metadataDescription: string;
  screen: (props: { data: ListingScreenData }) => React.ReactNode;
  screenData: {
    breadcrumb: string;
    title: string;
    description?: string;
    prefix?: string;
    featuredLabel?: string;
  };
  /**
   * Opt into loading the public homepage settings so the screen can render
   * the site tagline. Pages without this flag skip the homepage request.
   */
  includeFooterTagline?: boolean;
}

export function createPostListingPage(config: PostListingConfig) {
  async function ListingPage({
    searchParams,
  }: {
    searchParams: Promise<{ page?: string }>;
  }) {
    const { page } = await searchParams;
    const requested = parsePageParam(page);
    const Screen = config.screen;

    const [posts, homepage] = config.includeFooterTagline
      ? await Promise.all([getPosts(config.category, requested), getHomepage()])
      : [await getPosts(config.category, requested), null];

    // A page past the end renders an empty slice with pagination that cannot
    // lead back. Send the reader to the real last page instead.
    if (isPastLastPage(requested, posts.last_page)) {
      redirect(pageHref(config.basePath ?? config.screenData.prefix ?? "/", clampPage(requested, posts.last_page)));
    }

    const footerTagline = config.includeFooterTagline
      ? asTagline(homepage?.settings?.tagline)
      : undefined;

    return (
      <Screen
        data={{
          ...mapListingScreenData(posts.data, {
            ...config.screenData,
            pagination: {
              currentPage: posts.current_page,
              lastPage: posts.last_page,
            },
          }),
          ...(footerTagline === undefined ? null : { footerTagline }),
        }}
      />
    );
  }

  // Page 2+ gets the bare listing route as canonical so paginated URLs don't
  // compete with the base page in search indexes.
  async function generateMetadata({
    searchParams,
  }: {
    searchParams: Promise<{ page?: string }>;
  }): Promise<Metadata> {
    const pageNum = Math.max(1, Number((await searchParams).page) || 1);
    const base = buildListingMetadata(config.metadataTitle, config.metadataDescription);
    if (pageNum > 1 && config.basePath) {
      return { ...base, alternates: { canonical: config.basePath } };
    }
    return base;
  }

  return {
    default: ListingPage,
    generateMetadata,
  };
}
