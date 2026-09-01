import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "artikel",
  basePath: "/artikel",
  metadataTitle: "Artikel",
  metadataDescription: "Kumpulan artikel terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Artikel",
    title: "Artikel",
    description: "Kumpulan artikel dan tulisan dari PN Tanah Grogot.",
    prefix: "/artikel",
    featuredLabel: "Artikel unggulan",
  },
});

export { Page as default, generateMetadata };
