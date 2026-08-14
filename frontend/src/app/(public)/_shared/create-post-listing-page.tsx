import { getPosts } from "@/lib/cms-client";
import { mapListingScreenData } from "@/lib/cms-mappers";
import { buildListingMetadata } from "@/lib/seo";

import type { ListingScreenData } from "@/lib/cms-types";
import type { Metadata } from "next";

export interface PostListingConfig {
  category: string;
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
}

export function createPostListingPage(config: PostListingConfig) {
  async function ListingPage({
    searchParams,
  }: {
    searchParams: Promise<{ page?: string }>;
  }) {
    const { page } = await searchParams;
    const pageNum = Math.max(1, Number(page) || 1);
    const posts = await getPosts(config.category, pageNum);
    const Screen = config.screen;

    return (
      <Screen
        data={mapListingScreenData(posts.data, {
          ...config.screenData,
          pagination: {
            currentPage: posts.current_page,
            lastPage: posts.last_page,
          },
        })}
      />
    );
  }

  return {
    default: ListingPage,
    metadata: buildListingMetadata(config.metadataTitle, config.metadataDescription),
  };
}
