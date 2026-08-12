import { resolveBrowserMediaUrl } from "@/lib/api-config";

import type { MaklumatScreenData, SiteSettingsView } from "@/lib/cms-types";

export function mapMaklumatScreenData(settings: SiteSettingsView): MaklumatScreenData {
  const documents = [
    {
      id: "publik" as const,
      key: "publik",
      title: "Maklumat Pelayanan",
      badge: "Standar Layanan",
      description: "Pernyataan komitmen pelayanan pengadilan kepada masyarakat pencari keadilan.",
    },
    {
      id: "informasi" as const,
      key: "informasi",
      title: "Maklumat Pelayanan Informasi",
      badge: "Layanan Informasi Publik",
      description: "Komitmen keterbukaan informasi publik dan pelayanan informasi yang bertanggung jawab.",
    },
  ];

  return {
    breadcrumb: "Beranda / Maklumat Pelayanan",
    title: "Maklumat Pelayanan Publik",
    description: "Komitmen Pengadilan Negeri Tanah Grogot dalam memberikan layanan peradilan yang cepat, sederhana, transparan, akuntabel, dan mudah diakses masyarakat.",
    assets: documents.map((document) => {
      const rawValue = settings.maklumatAssets[document.key]?.trim() ?? "";
      const resolved = rawValue ? resolveBrowserMediaUrl(rawValue) : null;

      return {
        id: document.id,
        title: document.title,
        badge: document.badge,
        description: document.description,
        image: resolved,
        href: resolved,
        isConfigured: Boolean(resolved),
      };
    }),
  };
}
