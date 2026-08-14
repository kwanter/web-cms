import { AchievementScreen } from "@/components/public-pages";

import { createPostListingPage } from "../_shared/create-post-listing-page";

const { default: Page, metadata } = createPostListingPage({
  category: "prestasi",
  metadataTitle: "Prestasi",
  metadataDescription: "Kumpulan prestasi terbaru dari Pengadilan Negeri Tanah Grogot.",
  screen: AchievementScreen,
  screenData: {
    breadcrumb: "Beranda / Prestasi",
    title: "Prestasi unggulan + visual sertifikat",
    description: undefined,
    prefix: "/prestasi",
    featuredLabel: "Prestasi unggulan",
  },
});

export { Page as default, metadata };
