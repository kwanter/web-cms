import { AnnouncementScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "pengumuman",
  metadataTitle: "Pengumuman",
  metadataDescription: "Kumpulan pengumuman terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: AnnouncementScreen,
  screenData: {
    breadcrumb: "Beranda / Pengumuman",
    title: "Pengumuman resmi",
    description: undefined,
    prefix: "/pengumuman",
    featuredLabel: "Pengumuman terbaru",
  },
});

export { Page as default, metadata };
