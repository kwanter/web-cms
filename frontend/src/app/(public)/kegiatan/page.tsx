import { NewsListingScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "kegiatan",
  basePath: "/kegiatan",
  metadataTitle: "Kegiatan",
  metadataDescription: "Kumpulan kegiatan terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: NewsListingScreen,
  screenData: {
    breadcrumb: "Kegiatan",
    title: "Kegiatan pengadilan",
    description: undefined,
    prefix: "/kegiatan",
    featuredLabel: "Kegiatan unggulan",
  },
});

export { Page as default, generateMetadata };
