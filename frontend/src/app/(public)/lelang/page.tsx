import { ProcurementScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "lelang",
  basePath: "/lelang",
  metadataTitle: "Lelang",
  metadataDescription: "Kumpulan lelang terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: ProcurementScreen,
  screenData: {
    breadcrumb: "Lelang",
    title: "Lelang aktif",
    description: "Informasi pengadaan barang dan jasa serta arsip lelang Pengadilan Negeri Tanah Grogot.",
    prefix: "/lelang",
    featuredLabel: "Lelang terbaru",
  },
});

export { Page as default, generateMetadata };
