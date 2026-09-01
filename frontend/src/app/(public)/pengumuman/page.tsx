import { AnnouncementScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, generateMetadata } = createPostListingPage({
  category: "pengumuman",
  basePath: "/pengumuman",
  metadataTitle: "Pengumuman",
  metadataDescription: "Kumpulan pengumuman terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: AnnouncementScreen,
  screenData: {
    breadcrumb: "Pengumuman",
    title: "Pengumuman resmi",
    description: undefined,
    prefix: "/pengumuman",
    featuredLabel: "Pengumuman terbaru",
  },
});

export { Page as default, generateMetadata };
