import type { ContactScreenData, SiteSettingsView } from "@/lib/cms-types";

export function mapContactScreenData(settings: SiteSettingsView): ContactScreenData {
  return {
    breadcrumb: "Beranda / Hubungi Kami",
    title: "Hubungi Kami",
    description: "Informasi kontak kantor dan kanal sosial resmi.",
    details: [
      { label: "Alamat", value: settings.address },
      { label: "Telepon", value: settings.phone },
      { label: "Email", value: settings.email },
      { label: "Jam Pelayanan", value: settings.officeHoursText || settings.serviceHours },
      ...Object.entries(settings.footerContactItems).map(([label, value]) => ({ label, value })),
    ],
    socialItems: Object.entries(settings.socialLinks).map(([label, href]) => ({
      title: label,
      meta: href,
      href,
    })),
    mapEmbed: settings.footerMapEmbed,
    aphLinks: Object.entries(settings.footerAphLinks).map(([label, href]) => ({
      title: label,
      meta: href,
      href,
    })),
  };
}
