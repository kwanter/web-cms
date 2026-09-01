import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "ucapan",
  basePath: "/ucapan",
  metadataTitle: "Ucapan",
  metadataDescription: "Kumpulan ucapan terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Ucapan",
    title: "Ucapan dan sambutan",
    description: "Kumpulan ucapan dan sambutan resmi dari PN Tanah Grogot.",
    prefix: "/ucapan",
    featuredLabel: "Ucapan unggulan",
  },
});

export { Page as default, generateMetadata };
