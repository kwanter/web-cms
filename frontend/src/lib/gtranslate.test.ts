import { describe, expect, it } from "vitest";

import {
  GT_CONTROL_SELECTOR,
  GT_DEFAULT_LANGUAGES,
  GT_PROVIDER_CSP_REQUIREMENTS,
  GT_SCRIPT_URL,
  GT_SOURCE_LANGUAGE,
  GT_SOURCE_OPTION,
  GT_TARGET_LANGUAGE,
  GT_TARGET_OPTION,
  GT_WRAPPER_SELECTOR,
  LANGUAGE_PREFERENCE_STORAGE_KEY,
  TRANSLATE_HOST_ELEMENT_ID,
  TRANSLATION_ALLOWED_PATH_PREFIXES,
  TRANSLATION_ALLOWED_PATHS,
  TRANSLATION_DENIED_PATH_PREFIXES,
  TRANSLATION_LANGUAGE_CHOICES,
  buildGtranslateSettings,
  clearStoredLanguage,
  documentLanguageFrom,
  isTranslationEligiblePath,
  providerOptionFor,
  readStoredLanguage,
  storeLanguage,
  translationCspSourcePatterns,
  type PreferenceStorage,
} from "@/lib/gtranslate";

/**
 * Provider contract for the GTranslate Free in-page widget.
 *
 * Every constant below was confirmed against the live provider in a browser
 * trial (see the plan/report for the captured network log): two scripts from
 * cdn.gtranslate.net and one CORS POST to translate-pa.googleapis.com. These
 * tests pin the contract so a silent provider change (or an accidental
 * wildcard) fails here instead of in production.
 */
describe("gtranslate provider contract", () => {
  it("pins the official free dropdown snippet URL", () => {
    expect(GT_SCRIPT_URL).toBe("https://cdn.gtranslate.net/widgets/latest/dropdown.js");
  });

  it("declares only the two origins the live widget actually needs", () => {
    expect(GT_PROVIDER_CSP_REQUIREMENTS).toEqual({
      scriptSrc: ["https://cdn.gtranslate.net"],
      connectSrc: ["https://translate-pa.googleapis.com"],
    });
  });

  it("never asks for a wildcard host, unsafe-eval, or a frame allowance", () => {
    const declared = Object.values(GT_PROVIDER_CSP_REQUIREMENTS).flat().join(" ");
    expect(declared).not.toContain("*");
    expect(declared).not.toContain("unsafe-eval");
    expect(declared).not.toContain("unsafe-inline");
  });

  it("defaults to Indonesian with English as the only offered translation", () => {
    expect(GT_SOURCE_LANGUAGE).toBe("id");
    expect(GT_TARGET_LANGUAGE).toBe("en");
    expect(GT_DEFAULT_LANGUAGES).toEqual(["id", "en"]);
    expect(GT_SOURCE_OPTION).toBe("id|id");
    expect(GT_TARGET_OPTION).toBe("id|en");
  });

  it("points the provider at our own isolated host element", () => {
    expect(TRANSLATE_HOST_ELEMENT_ID).toBe("pn-translate-host");
    expect(GT_WRAPPER_SELECTOR).toContain(TRANSLATE_HOST_ELEMENT_ID);
    expect(GT_CONTROL_SELECTOR).toContain(TRANSLATE_HOST_ELEMENT_ID);
    // The control lookup must stay scoped to the host: a provider select that
    // somehow lands elsewhere on the page must never be driven by us.
    expect(GT_CONTROL_SELECTOR.startsWith(`#${TRANSLATE_HOST_ELEMENT_ID}`)).toBe(true);
  });

  it("builds the settings object the provider reads from window", () => {
    expect(buildGtranslateSettings()).toEqual({
      default_language: "id",
      languages: ["id", "en"],
      wrapper_selector: GT_WRAPPER_SELECTOR,
    });
  });
});

describe("gtranslate route policy", () => {
  it("allows the published public pages", () => {
    const allowed = [
      "/",
      "/berita",
      "/berita/putusan-terbaru",
      "/pengumuman",
      "/artikel",
      "/jadwal-sidang",
      "/statistik-perkara",
      "/relaas",
      "/relaas/2026-01",
      "/halaman/profil",
      "/hubungi-kami",
      "/maklumat-pelayanan",
      "/kebijakan-privasi",
    ];

    for (const pathname of allowed) {
      expect(isTranslationEligiblePath(pathname), `${pathname} must be translatable`).toBe(true);
    }
  });

  it("never allows the CMS, login, or API surfaces", () => {
    const denied = ["/cms", "/cms/login", "/cms/dashboard/posts/1", "/api/visitors", "/maintenance"];

    for (const pathname of denied) {
      expect(isTranslationEligiblePath(pathname), `${pathname} must never load the provider`).toBe(false);
    }
  });

  it("excludes draft previews even though they live in the public route group", () => {
    const previews = [
      "/preview/posts/12",
      "/preview/pages/3",
      "/preview/sticky-menu",
      "/preview/404",
    ];

    for (const pathname of previews) {
      expect(isTranslationEligiblePath(pathname), `${pathname} must never load the provider`).toBe(false);
    }
  });

  it("denies unknown paths rather than defaulting open", () => {
    expect(isTranslationEligiblePath("/some-future-private-route")).toBe(false);
    expect(isTranslationEligiblePath("/berita-draft")).toBe(false);
    expect(isTranslationEligiblePath("")).toBe(false);
  });

  it("treats a missing pathname as ineligible instead of throwing", () => {
    // `usePathname()` is typed as `string | null` — Next returns null outside a
    // router context. The widget must render harmlessly (deny) rather than
    // crash the page it is mounted on.
    expect(isTranslationEligiblePath(null)).toBe(false);
    expect(isTranslationEligiblePath(undefined)).toBe(false);
  });

  it("normalizes trailing slashes and ignores query strings and hashes", () => {
    expect(isTranslationEligiblePath("/berita/")).toBe(true);
    expect(isTranslationEligiblePath("/berita?page=2")).toBe(true);
    expect(isTranslationEligiblePath("/berita#top")).toBe(true);
    expect(isTranslationEligiblePath("/preview/posts/12?token=abc")).toBe(false);
  });
});

describe("gtranslate document language detection", () => {
  it("recognizes the two languages the widget offers", () => {
    expect(documentLanguageFrom("id")).toBe("id");
    expect(documentLanguageFrom("id-ID")).toBe("id");
    expect(documentLanguageFrom("en")).toBe("en");
    expect(documentLanguageFrom("en-US")).toBe("en");
  });

  it("reports unknown for anything else so the UI never claims a translation it cannot prove", () => {
    expect(documentLanguageFrom("")).toBe("unknown");
    expect(documentLanguageFrom(null)).toBe("unknown");
    expect(documentLanguageFrom(undefined)).toBe("unknown");
    expect(documentLanguageFrom("fr")).toBe("unknown");
  });
});

describe("gtranslate language choice", () => {
  /** Map-backed stand-in for `Storage` (the suite stubs the global one). */
  class MapStorage implements PreferenceStorage {
    readonly entries: Map<string, string>;

    constructor(initial: Record<string, string> = {}) {
      this.entries = new Map(Object.entries(initial));
    }

    getItem(key: string): string | null {
      return this.entries.get(key) ?? null;
    }

    setItem(key: string, value: string): void {
      this.entries.set(key, value);
    }

    removeItem(key: string): void {
      this.entries.delete(key);
    }
  }

  const storageWith = (initial: Record<string, string> = {}): MapStorage => new MapStorage(initial);

  it("offers exactly the two languages, the Indonesian original first", () => {
    expect(TRANSLATION_LANGUAGE_CHOICES).toEqual([
      { value: "id", label: "Bahasa Indonesia" },
      { value: "en", label: "English" },
    ]);
  });

  it("keeps our own record of the choice, keyed apart from the provider's", () => {
    expect(LANGUAGE_PREFERENCE_STORAGE_KEY).toBe("pn-public-language");
    expect(LANGUAGE_PREFERENCE_STORAGE_KEY).not.toContain("GT");
  });

  it("only reads English as an opt-in, so anything unexpected keeps the page Indonesian", () => {
    const key = LANGUAGE_PREFERENCE_STORAGE_KEY;

    expect(readStoredLanguage(storageWith({ [key]: "en" }))).toBe("en");
    expect(readStoredLanguage(storageWith({ [key]: "id" }))).toBe("id");
    expect(readStoredLanguage(storageWith({ [key]: "fr" }))).toBe("id");
    expect(readStoredLanguage(storageWith({ [key]: "" }))).toBe("id");
    expect(readStoredLanguage(storageWith())).toBe("id");
    // The provider's own key is not what decides: a stale provider preference
    // must never load third-party code the visitor did not ask for here.
    expect(readStoredLanguage(storageWith({ __GT_TRANSLATE_LANGS: '{"tgtLang":"en"}' }))).toBe("id");
  });

  it("records and clears the visitor's choice", () => {
    const storage = storageWith();

    storeLanguage(storage, "en");
    expect(storage.getItem(LANGUAGE_PREFERENCE_STORAGE_KEY)).toBe("en");
    expect(readStoredLanguage(storage)).toBe("en");

    storeLanguage(storage, "id");
    expect(readStoredLanguage(storage)).toBe("id");

    clearStoredLanguage(storage);
    expect(storage.getItem(LANGUAGE_PREFERENCE_STORAGE_KEY)).toBeNull();
    expect(readStoredLanguage(storage)).toBe("id");
  });

  it("never throws when storage is blocked (private mode), it just stays Indonesian", () => {
    const blocked: PreferenceStorage = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("storage blocked");
      },
      removeItem: () => {
        throw new Error("storage blocked");
      },
    };

    expect(readStoredLanguage(blocked)).toBe("id");
    expect(() => storeLanguage(blocked, "en")).not.toThrow();
    expect(() => clearStoredLanguage(blocked)).not.toThrow();
  });

  it("maps our own choice onto the provider's `source|target` option values", () => {
    expect(providerOptionFor("en")).toBe(GT_TARGET_OPTION);
    expect(providerOptionFor("id")).toBe(GT_SOURCE_OPTION);
  });
});

/**
 * The CSP that admits the provider's two origins has to be scoped to the pages
 * where the provider may run. These tests keep that scope and the runtime's own
 * allowlist derived from one source, so neither half can drift silently.
 */
describe("gtranslate route-scoped CSP origins", () => {
  const cspCovers = (pathname: string): boolean =>
    translationCspSourcePatterns().some((pattern) => {
      const base = pattern.replace("/:path*", "");
      return pathname === base || pathname.startsWith(`${base}/`);
    });

  it("exports the public allowlist and the private denylist", () => {
    expect(TRANSLATION_ALLOWED_PATH_PREFIXES).toContain("/berita");
    expect(TRANSLATION_ALLOWED_PATH_PREFIXES).toContain("/halaman");
    expect(TRANSLATION_ALLOWED_PATH_PREFIXES).not.toContain("/preview");
    expect(TRANSLATION_ALLOWED_PATH_PREFIXES).not.toContain("/cms");
    expect(TRANSLATION_DENIED_PATH_PREFIXES).toEqual([
      "/preview",
      "/cms",
      "/api",
      "/maintenance",
      "/_next",
    ]);
  });

  it("derives the runtime allowlist and the CSP patterns from ONE shared list", () => {
    // The home page plus every published public prefix — and nothing else.
    expect(TRANSLATION_ALLOWED_PATHS).toEqual([
      "/",
      ...TRANSLATION_ALLOWED_PATH_PREFIXES,
    ]);
    expect(TRANSLATION_ALLOWED_PATHS).toHaveLength(
      TRANSLATION_ALLOWED_PATH_PREFIXES.length + 1,
    );
    // The CSP patterns are exactly the shared list, home page exact and the
    // rest as nested-path prefixes.
    expect(translationCspSourcePatterns()).toEqual([
      "/",
      ...TRANSLATION_ALLOWED_PATH_PREFIXES.map((prefix) => `${prefix}/:path*`),
    ]);
    for (const path of TRANSLATION_ALLOWED_PATHS) {
      expect(isTranslationEligiblePath(path), path).toBe(true);
    }
  });

  it("keeps the home page an exact match instead of a wildcard", () => {
    const patterns = translationCspSourcePatterns();

    expect(patterns[0]).toBe("/");
    expect(patterns, "a bare /:path* would grant the origins to every route").not.toContain(
      "/:path*",
    );
    expect(patterns).toContain("/berita/:path*");
    for (const pattern of patterns.slice(1)) {
      expect(pattern.endsWith("/:path*")).toBe(true);
    }
  });

  it("never scopes the provider's origins onto a private route", () => {
    for (const prefix of TRANSLATION_DENIED_PATH_PREFIXES) {
      expect(cspCovers(prefix), `the provider's origins would be granted to ${prefix}`).toBe(false);
      expect(cspCovers(`${prefix}/apa-saja`)).toBe(false);
    }
  });

  it("covers exactly the routes the runtime allows, and no others", () => {
    for (const prefix of TRANSLATION_ALLOWED_PATH_PREFIXES) {
      expect(isTranslationEligiblePath(prefix)).toBe(true);
      expect(isTranslationEligiblePath(`${prefix}/contoh`)).toBe(true);
      expect(cspCovers(prefix), `${prefix} is translatable but not CSP-scoped`).toBe(true);
      expect(cspCovers(`${prefix}/contoh`)).toBe(true);
    }

    expect(cspCovers("/")).toBe(true);
    expect(isTranslationEligiblePath("/")).toBe(true);
  });
});
