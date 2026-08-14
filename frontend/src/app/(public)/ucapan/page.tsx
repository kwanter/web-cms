import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "ucapan",
  metadataTitle: "Ucapan",
  metadataDescription: "Kumpulan ucapan terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Beranda / Ucapan",
    title: "Ucapan dan sambutan",
    description: "Kumpulan ucapan dan sambutan resmi dari PN Tanah Grogot.",
    prefix: "/ucapan",
    featuredLabel: "Ucapan unggulan",
  },
});

export { Page as default, metadata };
