import { describe, expect, it, vi } from "vitest";

import { mapContactScreenData } from "@/lib/cms-mappers/contact";
import {
  formatDate,
  getBooleanSetting,
  getNumberSetting,
  getRecordSetting,
  getStringSetting,
  isEmbedHost,
  mapApplicationListItem,
  mapApplicationSlide,
  mapKetuaProfile,
  mapMenu,
  safeRemoteUrl,
} from "@/lib/cms-mappers/shared";

import type { ApiApplication, ApiMenu, SiteSettingsView } from "@/lib/cms-types";

describe("formatDate", () => {
  it("reuses the Indonesian date format across a local day boundary", () => {
    const midnight = new Date(2026, 0, 1);
    const previous = new Date(midnight.getTime() - 1);
    const constructors = vi.spyOn(Intl, "DateTimeFormat");
    try {
      expect(formatDate(null)).toBe("Belum dipublikasikan");
      expect(formatDate(previous.toISOString())).toBe("31 Desember 2025");
      expect(formatDate(midnight.toISOString())).toBe("1 Januari 2026");
      expect(formatDate(midnight.toISOString())).toBe("1 Januari 2026");
      expect(constructors.mock.calls.length).toBeLessThanOrEqual(1);
    } finally {
      constructors.mockRestore();
    }
  });
});

describe("safeRemoteUrl", () => {
  it("returns null for empty/relative/unsafe schemes", () => {
    expect(safeRemoteUrl(null)).toBeNull();
    expect(safeRemoteUrl("/relative/path")).toBeNull();
    expect(safeRemoteUrl("javascript:alert(1)")).toBeNull();
    expect(safeRemoteUrl("data:text/html,x")).toBeNull();
  });

  it("allows http and https absolute URLs", () => {
    expect(safeRemoteUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeRemoteUrl("http://example.com/a")).toBe("http://example.com/a");
  });

  it("restricts embed mode to known media hosts", () => {
    expect(safeRemoteUrl("https://www.youtube.com/watch?v=abc", { embed: true }))
      .toBe("https://www.youtube.com/watch?v=abc");
    expect(safeRemoteUrl("https://player.vimeo.com/video/1", { embed: true }))
      .toBe("https://player.vimeo.com/video/1");
    expect(safeRemoteUrl("https://evil.com/embed", { embed: true })).toBeNull();
  });

  it("allowRelative keeps internal paths for nav mappers", () => {
    expect(safeRemoteUrl("/berita?x=1", { allowRelative: true })).toBe("/berita?x=1");
  });

  it("allowRelative never passes unsafe schemes", () => {
    expect(safeRemoteUrl("javascript:alert(1)", { allowRelative: true })).toBeNull();
    expect(safeRemoteUrl("data:text/html,x", { allowRelative: true })).toBeNull();
  });

  it("relative URLs stay dropped when the option is omitted", () => {
    expect(safeRemoteUrl("/berita?x=1")).toBeNull();
  });

  it("keeps protocol-relative URLs (they resolve to real absolute https URLs)", () => {
    // "//evil.com" is not a relative path: parsed against the sentinel base it
    // becomes an absolute https URL, so it is accepted by design.
    expect(safeRemoteUrl("//evil.com")).toBe("https://evil.com/");
  });
});

describe("isEmbedHost", () => {
  it("matches known embed providers exactly (no substring matching)", () => {
    expect(isEmbedHost("https://www.youtube.com/embed/x")).toBe(true);
    expect(isEmbedHost("https://youtube.com/embed/x")).toBe(true);
    expect(isEmbedHost("https://www.youtube-nocookie.com/embed/x")).toBe(true);
    expect(isEmbedHost("https://player.vimeo.com/video/1")).toBe(true);
    // Off-host URL with a trusted hostname smuggled into the query string.
    expect(isEmbedHost("https://evil.com/?x=www.youtube.com")).toBe(false);
    expect(isEmbedHost("https://evil.com/www.youtube.com")).toBe(false);
  });

  it("rejects non-URL and bare-path inputs", () => {
    expect(isEmbedHost("/storage/videos/upload.mp4")).toBe(false);
    expect(isEmbedHost("not a url")).toBe(false);
  });
});

describe("mapper URL validation", () => {
  const menu = (url: string, children?: ApiMenu[]): ApiMenu => ({
    label: "Menu",
    url,
    children,
  });

  it("mapMenu falls back to / for unsafe URLs and keeps internal paths", () => {
    expect(mapMenu(menu("javascript:alert(1)")).href).toBe("/");
    expect(mapMenu(menu("/berita")).href).toBe("/berita");
  });

  it("mapMenu validates nested children through the recursion", () => {
    const mapped = mapMenu(menu("/beranda", [menu("javascript:alert(1)"), menu("/profil")]));
    expect(mapped.children?.map((child) => child.href)).toEqual(["/", "/profil"]);
  });

  const application = (url_link: string): ApiApplication => ({
    name: "Aplikasi",
    slug: "aplikasi",
    description: null,
    url_link,
    icon_path: null,
    banner_path: null,
    category: "layanan",
    location: "homepage",
    is_active: true,
  });

  it("mapApplicationListItem falls back to / for unsafe URLs", () => {
    expect(mapApplicationListItem(application("javascript:alert(1)")).href).toBe("/");
    expect(mapApplicationListItem(application("https://app.example/id")).href).toBe(
      "https://app.example/id",
    );
  });

  it("mapApplicationSlide derives target from the validated URL", () => {
    const external = mapApplicationSlide(application("https://app.example/id"), 0);
    expect(external.href).toBe("https://app.example/id");
    expect(external.target).toBe("_blank");

    const internal = mapApplicationSlide(application("/layanan/aduan"), 0);
    expect(internal.href).toBe("/layanan/aduan");
    expect(internal.target).toBe("_self");

    const unsafe = mapApplicationSlide(application("javascript:alert(1)"), 0);
    expect(unsafe.href).toBe("/");
    expect(unsafe.target).toBe("_self");
  });

  // mapContactScreenData only reads the fields listed below; the rest of
  // SiteSettingsView is irrelevant to this mapper, hence the partial fixture.
  const settings = {
    address: "Jl. Test 1",
    phone: "0551-123",
    email: "info@example.go.id",
    officeHoursText: "",
    serviceHours: "08:00-14:00",
    footerContactItems: {},
    socialLinks: {
      "Instagram": "javascript:alert(1)",
      "YouTube": "https://youtube.com/@pntanahgrogot",
    },
    footerMapEmbed: "",
    footerAphLinks: {
      "Peraturan": "javascript:alert(1)",
      "Beranda": "/beranda",
    },
  } as unknown as SiteSettingsView;

  it("mapContactScreenData filters invalid entries out of social/aph arrays", () => {
    const data = mapContactScreenData(settings);

    expect(data.socialItems.map((item) => item.title)).toEqual(["YouTube"]);
    expect(data.socialItems[0].href).toBe("https://youtube.com/@pntanahgrogot");
    expect(data.aphLinks.map((item) => item.title)).toEqual(["Beranda"]);
    expect(data.aphLinks[0].href).toBe("/beranda");
    expect(data.aphLinks[0].meta).toBe("/beranda");
  });
});

describe("setting getters", () => {
  const settings = {
    str: "value",
    boolTrue: true,
    boolString: "1",
    number: 42,
    numberString: "3.5",
    record: { a: "x", b: 2, c: "y" },
  };

  it("getStringSetting returns string or fallback", () => {
    expect(getStringSetting(settings, "str", "fb")).toBe("value");
    expect(getStringSetting(settings, "missing", "fb")).toBe("fb");
    expect(getStringSetting(undefined, "str", "fb")).toBe("fb");
  });

  it("getBooleanSetting coerces bool and 'true'/'1'", () => {
    expect(getBooleanSetting(settings, "boolTrue", false)).toBe(true);
    expect(getBooleanSetting(settings, "boolString", false)).toBe(true);
    expect(getBooleanSetting(settings, "missing", true)).toBe(true);
  });

  it("getNumberSetting coerces number and numeric string", () => {
    expect(getNumberSetting(settings, "number", 0)).toBe(42);
    expect(getNumberSetting(settings, "numberString", 0)).toBe(3.5);
    expect(getNumberSetting(settings, "missing", 9)).toBe(9);
  });

  it("getRecordSetting keeps only string values", () => {
    expect(getRecordSetting(settings, "record")).toEqual({ a: "x", c: "y" });
    expect(getRecordSetting(settings, "missing")).toEqual({});
  });
});

describe("mapKetuaProfile", () => {
  it("resolves the configured portrait and name from settings", () => {
    const profile = mapKetuaProfile({
      ketua_greeting_image: "/storage/ketua/p.jpg",
      ketua_greeting_name: "Andi Hardiansyah",
    });

    expect(profile.image).toContain("/storage/ketua/p.jpg");
    expect(profile.image).toMatch(/^https?:\/\//);
    expect(profile.name).toBe("Andi Hardiansyah");
  });

  it("returns a null image and the default name when unconfigured", () => {
    expect(mapKetuaProfile({})).toEqual({
      image: null,
      name: "Ketua Pengadilan Negeri Tanah Grogot",
    });
    expect(mapKetuaProfile(undefined)).toEqual({
      image: null,
      name: "Ketua Pengadilan Negeri Tanah Grogot",
    });
  });
});
