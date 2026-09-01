import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "berita",
  basePath: "/berita",
  metadataTitle: "Berita",
  metadataDescription: "Kumpulan berita terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Berita",
    title: "Berita terbaru pengadilan",
    description: undefined,
    prefix: "/berita",
    featuredLabel: "Berita unggulan",
  },
});

export { Page as default, generateMetadata };
