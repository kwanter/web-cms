import {
  getBooleanSetting,
  getNumberSetting,
  getRecordSetting,
  getStringArraySetting,
  getStringSetting,
  mapMenu,
  resolvePublicMedia,
  safeRemoteUrl,
} from "./shared";

import type {
  ApiHomepageResponse,
  ApiNavigationResponse,
  ChromeViewModel,
  SiteSettingsView,
} from "@/lib/cms-types";

function sanitizeLinkRecord(record: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).flatMap(([label, href]) => {
      const safeHref = safeRemoteUrl(href.trim(), { allowRelative: true });
      return safeHref ? [[label, safeHref]] : [];
    }),
  );
}

/**
 * Maps homepage and navigation API data to the Chrome view model.
 *
 * The Chrome view model contains site-wide UI elements including header/footer
 * navigation, site settings, and visitor statistics displayed in the footer.
 *
 * @param homepage - Homepage API response containing settings and visitor stats
 * @param navigation - Navigation API response with header and footer menus
 * @returns Chrome view model for site-wide UI components
 */
export function mapChromeViewModel(
  homepage: Pick<ApiHomepageResponse, "settings" | "visitor_stats"> | null,
  navigation: ApiNavigationResponse,
): ChromeViewModel {
  const settings = homepage?.settings;
  const visitorStats = homepage?.visitor_stats ?? {
    total: 0,
    today: 0,
    week: 0,
    month: 0,
    year: 0,
  };

  const settingsView: SiteSettingsView = {
    title: getStringSetting(settings, "site_title", "Pengadilan Negeri Tanah Grogot"),
    formalTitle: getStringSetting(
      settings,
      "formal_title",
      "Mahkamah Agung Republik Indonesia",
    ),
    tagline: getStringSetting(
      settings,
      "tagline",
      "Transparan, akuntabel, dan responsif untuk layanan peradilan publik.",
    ),
    phone: getStringSetting(settings, "phone", "Telp. (0543) 21012"),
    email: getStringSetting(settings, "email", "pn.tanahgrogot@gmail.com"),
    address: getStringSetting(
      settings,
      "address",
      "Jl. Jenderal Sudirman No. 19, Tanah Grogot, Paser, Kalimantan Timur",
    ),
    serviceHours: getStringSetting(settings, "service_hours", "08.00 - 16.00 WITA"),
    officeHoursText: getStringSetting(settings, "office_hours_text", ""),
    sidebarNotes: getStringSetting(settings, "sidebar_notes", ""),
    waNumber: getStringSetting(settings, "wa_number", ""),
    socialLinks: sanitizeLinkRecord(getRecordSetting(settings, "social_links")),
    integrityLogos: Object.fromEntries(
      Object.entries({
        WBK: resolvePublicMedia(safeRemoteUrl(getStringSetting(settings, "wbk_logo", "").trim(), { allowRelative: true }), ""),
        WBBM: resolvePublicMedia(safeRemoteUrl(getStringSetting(settings, "wbbm_logo", "").trim(), { allowRelative: true }), ""),
      }).filter(([, value]) => value !== ""),
    ),
    footerLinks: sanitizeLinkRecord(getRecordSetting(settings, "footer_links")),
    footerAphLinks: sanitizeLinkRecord(getRecordSetting(settings, "footer_aph_links")),
    footerContactItems: getRecordSetting(settings, "footer_contact_items"),
    footerLayananLinks: sanitizeLinkRecord(getRecordSetting(settings, "footer_layanan_links")),
    footerMapEmbed: getStringSetting(settings, "footer_map_embed", ""),
    sidebarLinks: sanitizeLinkRecord(getRecordSetting(settings, "sidebar_links")),
    surveyFormUrl: safeRemoteUrl(getStringSetting(settings, "survey_form_url", "").trim(), { allowRelative: true }) ?? "",
    maklumatAssets: Object.fromEntries(
      Object.entries({
        publik: getStringSetting(settings, "maklumat_publik_image", ""),
        informasi: getStringSetting(settings, "maklumat_informasi_image", ""),
      }).filter(([, value]) => value !== ""),
    ),
    accessibilityDefaults: getRecordSetting(settings, "accessibility_defaults"),
    accessibility: {
      enabled: getBooleanSetting(settings, "accessibility_enabled", true),
      defaultFontScale: getNumberSetting(settings, "accessibility_default_font_scale", 1),
      defaultContrast: getStringSetting(settings, "accessibility_default_contrast", "normal") as "normal" | "high" | "dark" | "yellow_black",
      defaultMotion: getStringSetting(settings, "accessibility_default_motion", "system") as "system" | "reduce",
      features: {
        skipLinks: getBooleanSetting(settings, "accessibility_show_skip_links", true),
        readingGuide: getBooleanSetting(settings, "accessibility_show_reading_guide", true),
        focusMode: getBooleanSetting(settings, "accessibility_show_focus_mode", true),
        dyslexiaFont: getBooleanSetting(settings, "accessibility_show_dyslexia_font", true),
      },
    },
    textToSpeech: {
      enabled: getBooleanSetting(settings, "tts_enabled", false),
      provider: getStringSetting(settings, "tts_provider", "browser") as "browser" | "ninerouter",
      voice: getStringSetting(settings, "tts_default_voice", ""),
      rate: getNumberSetting(settings, "tts_default_rate", 1),
      pitch: getNumberSetting(settings, "tts_default_pitch", 1),
      hoverEnabled: getBooleanSetting(settings, "tts_hover_enabled", false),
      hoverDelayMs: getNumberSetting(settings, "tts_hover_delay_ms", 700),
      selectionEnabled: getBooleanSetting(settings, "tts_selection_enabled", true),
      maxChars: getNumberSetting(settings, "tts_max_chars", 300),
      ignoreSelectors: getStringArraySetting(settings, "tts_ignore_selectors", [".accessibility-widget", "input", "textarea", "select", "button", "[data-no-tts]"]),
    },
    visitorStats,
    serviceHoursMonThu: getStringSetting(settings, "service_hours_mon_thu", "08:30 - 16:00 WITA"),
    breakHoursMonThu: getStringSetting(settings, "break_hours_mon_thu", "12:00 - 13:00 WITA"),
    serviceHoursFri: getStringSetting(settings, "service_hours_fri", "08:00 - 16:00 WITA"),
    breakHoursFri: getStringSetting(settings, "break_hours_fri", "12:00 - 13:30 WITA"),
    maintenanceEnabled: Boolean(settings?.["maintenance_enabled"] ?? false),
    maintenanceMessage: (settings?.["maintenance_message"] as string | null) ?? null,
  };

  return {
    settings: settingsView,
    headerMenu: navigation.header.map(mapMenu),
    footerMenu: navigation.footer.map(mapMenu),
  };
}
