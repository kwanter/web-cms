import { RelaasScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "relaas",
  basePath: "/relaas",
  metadataTitle: "Relaas",
  metadataDescription: "Kumpulan relaas terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: RelaasScreen,
  screenData: {
    breadcrumb: "Relaas",
    title: "Relaas panggilan sidang",
    description: undefined,
    prefix: "/relaas",
    featuredLabel: "Relaas terbaru",
  },
});

export { Page as default, generateMetadata };
