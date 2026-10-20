/**
 * GTranslate Free in-page translation widget — provider contract.
 *
 * The public site serves Indonesian by default. An English reading is offered
 * as an explicit, per-page opt-in: nothing is fetched from the provider until
 * the visitor activates it (see `gtranslate-runtime.ts` for the imperative
 * part and `components/public/language-translator.tsx` for the UI).
 *
 * Everything pinned below was verified against the live provider in a browser
 * trial. The free widget is an in-page translator, not an iframe embed: after
 * activation it reads the document's text nodes and re-renders them in the
 * target language.
 *
 * Observed provider traffic (the complete list for the two-language
 * Indonesian → English setup):
 *
 *   1. GET  https://cdn.gtranslate.net/widgets/latest/dropdown.js  (script)
 *   2. GET  https://cdn.gtranslate.net/widgets/latest/lib.min.js   (script,
 *           injected by 1; ~112 KB, installs a MutationObserver that keeps
 *           translating content added to the DOM afterwards)
 *   3. OPTIONS + POST https://translate-pa.googleapis.com/v1/translateHtml
 *           with the page's text nodes and the page title in the body
 *
 * No other origin, style, font, image or frame is requested. The provider
 * neither needs nor asks for 'unsafe-eval'. There is no iframe and no
 * Google-owned banner: the isolation is entirely up to us (see the runtime).
 */

/** The host element we own. The provider's widget is confined to it. */
export const TRANSLATE_HOST_ELEMENT_ID = "pn-translate-host";

/** Class the provider looks for inside our host element. */
export const GT_WRAPPER_CLASS = "gtranslate_wrapper";

/**
 * Official free dropdown snippet. `latest` is the path GTranslate documents
 * (https://gtranslate.io/website-translator-widget); it is not a versioned
 * artifact, so its contents can change without notice — a residual supply
 * chain risk recorded in the delivery report.
 */
export const GT_SCRIPT_URL = "https://cdn.gtranslate.net/widgets/latest/dropdown.js";

/** Origins the live widget needs. Nothing else may be granted for it. */
export const GT_PROVIDER_CSP_REQUIREMENTS = {
  scriptSrc: ["https://cdn.gtranslate.net"],
  connectSrc: ["https://translate-pa.googleapis.com"],
} as const;

export const GT_SOURCE_LANGUAGE = "id";
export const GT_TARGET_LANGUAGE = "en";
export const GT_DEFAULT_LANGUAGES: readonly string[] = [GT_SOURCE_LANGUAGE, GT_TARGET_LANGUAGE];

/**
 * The provider's own `<select>` option values are `source|target`, so the
 * original language is a real, selectable target — that is how a visitor
 * returns to Indonesian without a reload.
 */
export const GT_SOURCE_OPTION = `${GT_SOURCE_LANGUAGE}|${GT_SOURCE_LANGUAGE}`;
export const GT_TARGET_OPTION = `${GT_SOURCE_LANGUAGE}|${GT_TARGET_LANGUAGE}`;

/** Provider preference key (JSON `{ srcLang, tgtLang }`), cleared on reset. */
export const GT_PREFERENCE_STORAGE_KEY = "__GT_TRANSLATE_LANGS";

export const GT_WRAPPER_SELECTOR = `#${TRANSLATE_HOST_ELEMENT_ID} .${GT_WRAPPER_CLASS}`;

/**
 * The provider's language control, looked up strictly inside our host. Scoping
 * the query means a stray select elsewhere on the page can never be driven by
 * this widget.
 */
export const GT_CONTROL_SELECTOR = `#${TRANSLATE_HOST_ELEMENT_ID} select`;

export type GtranslateSettings = {
  default_language: string;
  languages: string[];
  wrapper_selector: string;
};

export function buildGtranslateSettings(): GtranslateSettings {
  return {
    default_language: GT_SOURCE_LANGUAGE,
    languages: [...GT_DEFAULT_LANGUAGES],
    wrapper_selector: GT_WRAPPER_SELECTOR,
  };
}

/**
 * Published public routes that may load the provider — an allowlist, not a
 * denylist: a route added later stays untranslated until it is listed here.
 *
 * Exported because the Content-Security-Policy has to be scoped to exactly the
 * routes where the provider may run: `script-src https://cdn.gtranslate.net`
 * and `connect-src https://translate-pa.googleapis.com` must not be granted to
 * the CMS, the API or a draft preview. Use `translationCspSourcePatterns()`
 * rather than these strings directly — the home page is an exact match, not a
 * prefix, and that difference is what keeps `/:path*` away from private routes.
 */
export const TRANSLATION_ALLOWED_PATH_PREFIXES: readonly string[] = [
  "/aplikasi",
  "/artikel",
  "/berita",
  "/galeri",
  "/halaman",
  "/hubungi-kami",
  "/jadwal-sidang",
  "/kebijakan-privasi",
  "/kegiatan",
  "/lelang",
  "/liputan",
  "/maklumat-pelayanan",
  "/pencarian",
  "/pengumuman",
  "/prestasi",
  "/relaas",
  "/statistik-perkara",
  "/status",
  "/survei",
  "/ucapan",
];

/**
 * Never translatable, even if an entry above would otherwise match. `/preview/*`
 * renders unpublished drafts and lives in the public route group, so it must be
 * named explicitly in the exclusions to make the decision visible rather than
 * implicit.
 */
export const TRANSLATION_DENIED_PATH_PREFIXES: readonly string[] = [
  "/preview",
  "/cms",
  "/api",
  "/maintenance",
  "/_next",
];

/**
 * The home page is translatable and is matched *exactly*: a `/:path*` pattern
 * would also cover `/preview`, `/cms` and the API.
 */
export const TRANSLATION_HOME_PATH = "/";

/**
 * THE single translation route allowlist: the home page plus the published
 * public prefixes.
 *
 * Both the runtime eligibility check (`isTranslationEligiblePath`) and the
 * host-scoped CSP route patterns (`translationCspSourcePatterns`) are derived
 * from this ONE list, so a route can never be runtime-eligible without being
 * CSP-scoped — or the other way round.
 */
export const TRANSLATION_ALLOWED_PATHS: readonly string[] = [
  TRANSLATION_HOME_PATH,
  ...TRANSLATION_ALLOWED_PATH_PREFIXES,
];

/**
 * The route patterns a host config needs in order to scope the provider's CSP
 * origins to the pages that may use them.
 *
 * The list is derived from the same allowlist the runtime gates on, so a route
 * can never be CSP-permitted without being runtime-permitted (or vice versa).
 * Both entries and denials are covered by tests in `gtranslate.test.ts`.
 */
export function translationCspSourcePatterns(): string[] {
  return TRANSLATION_ALLOWED_PATHS.map((path) =>
    path === TRANSLATION_HOME_PATH ? path : `${path}/:path*`,
  );
}

/** Splits off query/hash and normalizes to a leading-slash, no-trailing-slash form. */
function normalizePathname(pathname: string | null | undefined): string {
  if (typeof pathname !== "string") return "";
  const withoutQuery = pathname.split("?")[0]?.split("#")[0] ?? "";
  if (!withoutQuery.startsWith("/")) return "";
  const trimmed = withoutQuery.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * True only for published public pages. Draft previews, the CMS, and the API
 * must never load third-party translation code: the widget sends page text to
 * a third party and keeps mutating the DOM after it is activated.
 *
 * `pathname` may be `null`: Next's `usePathname()` is typed `string | null` and
 * returns null outside a router context. An unknown path is ineligible.
 */
export function isTranslationEligiblePath(pathname: string | null | undefined): boolean {
  const normalized = normalizePathname(pathname);
  if (normalized === "") return false;
  if (TRANSLATION_DENIED_PATH_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix))) return false;
  return TRANSLATION_ALLOWED_PATHS.some((path) => matchesPrefix(normalized, path));
}

export type DocumentLanguage = "id" | "en" | "unknown";

/**
 * Maps a document language tag onto the languages this widget offers. Anything
 * else is `unknown` so callers never claim "English is active" on a signal
 * they cannot interpret.
 */
export function documentLanguageFrom(lang: string | null | undefined): DocumentLanguage {
  const primary = (lang ?? "").trim().toLowerCase().split("-")[0];
  if (primary === GT_SOURCE_LANGUAGE) return "id";
  if (primary === GT_TARGET_LANGUAGE) return "en";
  return "unknown";
}

/** The two languages the control offers, Indonesian (the original) first. */
export type TranslationLanguage = "id" | "en";

export const TRANSLATION_LANGUAGE_CHOICES: readonly {
  value: TranslationLanguage;
  label: string;
}[] = [
  { value: GT_SOURCE_LANGUAGE, label: "Bahasa Indonesia" },
  { value: GT_TARGET_LANGUAGE, label: "English" },
];

/**
 * Our own record of the visitor's opt-in — deliberately *not* the provider's
 * `__GT_TRANSLATE_LANGS` key.
 *
 * The provider key is written by third-party code and describes what that
 * script would like to do; this key is what authorises us to fetch the script
 * at all. Reading the decision from our own key means a stale or forged
 * provider preference can never cause a third-party script to load on a page
 * the visitor never opted in to. (The provider key is still mirrored whenever
 * we do load it — see `rememberProviderLanguage` — because the provider
 * applies that preference itself while its script runs.)
 */
export const LANGUAGE_PREFERENCE_STORAGE_KEY = "pn-public-language";

/** The subset of `Storage` this module needs, so it can be faked in tests. */
export type PreferenceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Reads the visitor's recorded choice. Anything that is not an explicit
 * "en" — absent, empty, unknown, unreadable storage — means the Indonesian
 * original, which is the page's default state anyway.
 */
export function readStoredLanguage(storage: PreferenceStorage): TranslationLanguage {
  try {
    return storage.getItem(LANGUAGE_PREFERENCE_STORAGE_KEY) === GT_TARGET_LANGUAGE
      ? GT_TARGET_LANGUAGE
      : GT_SOURCE_LANGUAGE;
  } catch {
    return GT_SOURCE_LANGUAGE;
  }
}

/** Records the visitor's choice. Storage may be blocked (private mode) — never throw. */
export function storeLanguage(storage: PreferenceStorage, language: TranslationLanguage): void {
  try {
    storage.setItem(LANGUAGE_PREFERENCE_STORAGE_KEY, language);
  } catch {
    // The page still translates for this document; it just cannot be remembered.
  }
}

/** Forgets the choice entirely (the visitor returned to the Indonesian original). */
export function clearStoredLanguage(storage: PreferenceStorage): void {
  try {
    storage.removeItem(LANGUAGE_PREFERENCE_STORAGE_KEY);
  } catch {
    // See storeLanguage.
  }
}

/** Our language state mapped onto the provider's own `source|target` option values. */
export function providerOptionFor(language: TranslationLanguage): string {
  return language === GT_TARGET_LANGUAGE ? GT_TARGET_OPTION : GT_SOURCE_OPTION;
}
