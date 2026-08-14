import { RelaasScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "relaas",
  metadataTitle: "Relaas",
  metadataDescription: "Kumpulan relaas terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: RelaasScreen,
  screenData: {
    breadcrumb: "Beranda / Relaas",
    title: "Relaas panggilan sidang",
    description: undefined,
    prefix: "/relaas",
    featuredLabel: "Relaas terbaru",
  },
});

export { Page as default, metadata };
