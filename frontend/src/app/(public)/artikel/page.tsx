import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "artikel",
  metadataTitle: "Artikel",
  metadataDescription: "Kumpulan artikel terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Beranda / Artikel",
    title: "Artikel",
    description: "Kumpulan artikel dan tulisan dari PN Tanah Grogot.",
    prefix: "/artikel",
    featuredLabel: "Artikel unggulan",
  },
});

export { Page as default, metadata };
