import { safeRemoteUrl } from "./shared";

import type { ContactScreenData, SiteSettingsView } from "@/lib/cms-types";

/**
 * Footer link maps are staff-authored settings that render as public hrefs
 * (S2): validate with allowRelative (internal paths are legitimate) and DROP
 * entries that fail — a social icon linking "/" is worse than an absent one.
 * `meta` carries the validated value, not the raw input.
 */
function mapLinkEntries(entries: Record<string, string>): ContactScreenData["socialItems"] {
  return Object.entries(entries).flatMap(([label, href]) => {
    const safeHref = safeRemoteUrl(href, { allowRelative: true });

    return safeHref ? [{ title: label, meta: safeHref, href: safeHref }] : [];
  });
}

export function mapContactScreenData(settings: SiteSettingsView): ContactScreenData {
  return {
    breadcrumb: "Hubungi Kami",
    title: "Hubungi Kami",
    description: "Informasi kontak kantor dan kanal sosial resmi.",
    details: [
      { label: "Alamat", value: settings.address },
      { label: "Telepon", value: settings.phone },
      { label: "Email", value: settings.email },
      { label: "Jam Pelayanan", value: settings.officeHoursText || settings.serviceHours },
      ...Object.entries(settings.footerContactItems).map(([label, value]) => ({ label, value })),
    ],
    socialItems: mapLinkEntries(settings.socialLinks),
    mapEmbed: settings.footerMapEmbed,
    aphLinks: mapLinkEntries(settings.footerAphLinks),
  };
}
