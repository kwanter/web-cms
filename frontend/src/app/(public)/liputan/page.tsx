import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "liputan",
  metadataTitle: "Liputan",
  metadataDescription: "Kumpulan liputan terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Beranda / Liputan",
    title: "Liputan media",
    description: undefined,
    prefix: "/liputan",
    featuredLabel: "Liputan unggulan",
  },
});

export { Page as default, metadata };
