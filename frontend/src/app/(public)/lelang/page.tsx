import { ProcurementScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "lelang",
  metadataTitle: "Lelang",
  metadataDescription: "Kumpulan lelang terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: ProcurementScreen,
  screenData: {
    breadcrumb: "Beranda / Lelang",
    title: "Lelang aktif",
    description: "Ringkasan status pengadaan dan arsip lelang dari backend CMS.",
    prefix: "/lelang",
    featuredLabel: "Lelang terbaru",
  },
});

export { Page as default, metadata };
