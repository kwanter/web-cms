import { mapApplicationListItem } from "./shared";

import type { ApiApplication, ApplicationsScreenData } from "@/lib/cms-types";

export function mapApplicationsScreenData(
  applications: ApiApplication[],
): ApplicationsScreenData {
  return {
    breadcrumb: "Beranda / Aplikasi",
    title: "Banner inovasi unggulan",
    description: "Kumpulan aplikasi dan inovasi layanan digital yang ditarik langsung dari CMS.",
    items: applications.map(mapApplicationListItem),
  };
}
