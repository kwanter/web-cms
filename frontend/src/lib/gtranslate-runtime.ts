/**
 * GTranslate Free in-page translation widget — imperative runtime.
 *
 * This module owns every side effect the widget has on the page. Nothing here
 * runs until the visitor activates the translation, and nothing here is loaded
 * as a module-level side effect: the provider script is injected by
 * `loadProviderScript()` on demand.
 *
 * The runtime belongs to the *shell* rather than to the control that switches
 * it on (see `components/public/translation/public-translation.tsx`): the
 * visitor's choice is remembered in our own key, so every later public page
 * resumes it even though only the home sidebar renders a control. A private
 * route (`/preview/*`, `/cms/*`) never reaches this module at all.
 *
 * Isolation model (why this file exists at all):
 *
 *  - The provider's DOM lives inside our own host element
 *    (`#pn-translate-host`), never in the app's chrome.
 *  - Removing the injected `<script>` is NOT isolation. Once `lib.min.js` has
 *    run it keeps a MutationObserver that translates any content added to the
 *    document afterwards — including content an SPA navigation would render.
 *    That is why a translated document must be torn down instead of navigated
 *    inside: `installHardNavigationGuard()` forces a real document navigation
 *    for every same-origin link activation while translation is active, so the
 *    provider never sees a later route (`/preview/*`, `/cms/*`, …).
 *  - Only unmodified primary activations are taken over. Modified clicks
 *    (Cmd/Ctrl/Shift/Alt, middle click), `target="_blank"`, downloads and
 *    non-navigating schemes keep the browser's native behaviour: a new tab
 *    starts from an untranslated document.
 */

import {
  GT_CONTROL_SELECTOR,
  GT_PREFERENCE_STORAGE_KEY,
  GT_SCRIPT_URL,
  GT_SOURCE_LANGUAGE,
  GT_TARGET_LANGUAGE,
  buildGtranslateSettings,
  documentLanguageFrom,
  providerOptionFor,
  type DocumentLanguage,
  type TranslationLanguage,
} from "./gtranslate";

export type TranslationRuntimeContext = {
  document: Document;
  /**
   * The page's global window. Typed as `Window & typeof globalThis` because the
   * runtime dispatches events through its constructors (`new
   * ctx.window.Event(...)`) — the provider's own listeners must receive a real
   * event, so the runtime cannot use a jsdom-only shortcut here.
   */
  window: Window & typeof globalThis;
  /** Poll interval for readiness checks. */
  pollMs?: number;
  /** How long to wait for the provider's language control to render. */
  controlTimeoutMs?: number;
  /** How long to wait for the document to actually switch language. */
  languageTimeoutMs?: number;
  /**
   * How long to wait for the provider script to fire `load`. A blocked or
   * silently dropped request fires neither `load` nor `error`, which used to
   * leave the caller's promise pending forever.
   */
  scriptTimeoutMs?: number;
  /** Navigation injection point; defaults to a real document navigation. */
  navigate?: (href: string) => void;
};

const SCRIPT_MARKER_ATTRIBUTE = "data-pn-translate-provider";
const DEFAULT_POLL_MS = 120;
const DEFAULT_CONTROL_TIMEOUT_MS = 8_000;
const DEFAULT_LANGUAGE_TIMEOUT_MS = 12_000;
const DEFAULT_SCRIPT_TIMEOUT_MS = 15_000;

type ResolvedContext = Required<Omit<TranslationRuntimeContext, "navigate">> & {
  navigate: (href: string) => void;
};

function resolve(ctx: TranslationRuntimeContext): ResolvedContext {
  return {
    document: ctx.document,
    window: ctx.window,
    pollMs: ctx.pollMs ?? DEFAULT_POLL_MS,
    controlTimeoutMs: ctx.controlTimeoutMs ?? DEFAULT_CONTROL_TIMEOUT_MS,
    languageTimeoutMs: ctx.languageTimeoutMs ?? DEFAULT_LANGUAGE_TIMEOUT_MS,
    scriptTimeoutMs: ctx.scriptTimeoutMs ?? DEFAULT_SCRIPT_TIMEOUT_MS,
    navigate: ctx.navigate ?? ((href: string) => ctx.window.location.assign(href)),
  };
}

/**
 * Polls `read` until it returns a value or the budget runs out. Uses
 * `window.setTimeout` (not a timer library) so a test can inject a fake window.
 */
function pollUntil<T>(
  ctx: ResolvedContext,
  timeoutMs: number,
  read: () => T | null,
): Promise<T | null> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const attempt = () => {
      const value = read();
      if (value !== null) {
        resolve(value);
        return;
      }
      if (Date.now() >= deadline) {
        resolve(null);
        return;
      }
      ctx.window.setTimeout(attempt, ctx.pollMs);
    };
    attempt();
  });
}

/**
 * Injects the provider script exactly once. Idempotent: a second call while
 * the widget is already loading resolves immediately.
 */
export function loadProviderScript(input: TranslationRuntimeContext): Promise<void> {
  const ctx = resolve(input);
  const { document: doc, window: win } = ctx;

  const existing = doc.querySelector<HTMLScriptElement>(`script[${SCRIPT_MARKER_ATTRIBUTE}]`);
  if (existing) return Promise.resolve();

  // The provider reads this global when its script executes, so it must be in
  // place before the element is attached.
  (win as { gtranslateSettings?: unknown }).gtranslateSettings = buildGtranslateSettings();

  return new Promise((resolve, reject) => {
    const script = doc.createElement("script");
    // A script that is blocked without an error event (offline, an extension,
    // a stalled CDN) fires neither handler. Bound the wait so the caller's
    // busy lock is released and the reader can retry.
    const settle = (error?: Error) => {
      win.clearTimeout(timer);
      if (!error) {
        resolve();
        return;
      }
      // Drop the dead element so a retry can inject a fresh one.
      script.remove();
      reject(error);
    };
    const timer = win.setTimeout(
      () => settle(new Error("GTranslate provider script did not load in time.")),
      ctx.scriptTimeoutMs,
    );
    script.src = GT_SCRIPT_URL;
    script.async = true;
    script.setAttribute(SCRIPT_MARKER_ATTRIBUTE, "1");
    script.addEventListener("load", () => settle(), { once: true });
    script.addEventListener(
      "error",
      () => settle(new Error("GTranslate provider script could not be loaded.")),
      { once: true },
    );
    doc.head.appendChild(script);
  });
}

/**
 * Looks the provider's control up strictly inside our host and marks it as
 * script-only.
 *
 * The runtime drives the provider's own `<select>` instead of reimplementing
 * it, but that control must never be a keyboard stop or an accessibility
 * surface of its own: it sits in a clip-hidden host, its options are English
 * internal values (`id|id`, `id|en`) and the widget already exposes
 * Indonesian-labelled buttons for both directions. `tabindex="-1"` takes it
 * out of the tab order, which is also what makes `aria-hidden` valid on a
 * focusable element.
 */
function adoptControl(ctx: ResolvedContext): HTMLSelectElement | null {
  const control = ctx.document.querySelector<HTMLSelectElement>(GT_CONTROL_SELECTOR);
  if (!control) return null;

  control.setAttribute("tabindex", "-1");
  control.setAttribute("aria-hidden", "true");
  return control;
}

/**
 * Waits for the provider to render its language control inside our host.
 * Returns `null` on timeout — callers must treat that as "not available"
 * rather than assuming the widget works.
 */
export async function waitForProviderControl(
  input: TranslationRuntimeContext,
): Promise<HTMLSelectElement | null> {
  const ctx = resolve(input);
  return pollUntil(ctx, ctx.controlTimeoutMs, () => adoptControl(ctx));
}

/**
 * Waits for the provider's own runtime (`lib.min.js`) when it is already on
 * its way.
 *
 * `dropdown.js` injects `lib.min.js` as soon as the document language differs
 * from the default — and our own preference priming guarantees exactly that —
 * but its `doGTranslate` only waits for that script when it is the one
 * injecting it: `load_tlib` takes the "already injected" branch and runs its
 * callback immediately. Driving the control inside that window makes the
 * provider call `__GT.translator` before `var __GT` exists, which surfaces as
 * an uncaught `ReferenceError: __GT is not defined` from `dropdown.js`.
 *
 * Returns true immediately when nothing is injected yet (a first-ever
 * translation, where `doGTranslate` owns the wait) and when the runtime has
 * already evaluated.
 */
export async function waitForProviderRuntime(input: TranslationRuntimeContext): Promise<boolean> {
  const ctx = resolve(input);
  const win = ctx.window as Window & {
    __GT?: { translator?: unknown };
    gt_translate_script?: unknown;
  };

  if ((win.__GT && win.__GT.translator) || !win.gt_translate_script) return true;

  const settled = await pollUntil(ctx, ctx.controlTimeoutMs, () => (win.__GT?.translator ? true : null));
  return settled === true;
}

/**
 * Drives the provider's own control — the real switch, not a replica.
 * Returns false when the control is missing.
 */
export function applyProviderLanguage(input: TranslationRuntimeContext, optionValue: string): boolean {
  const ctx = resolve(input);
  // Re-adopted on every call: the provider may replace the element when it
  // re-renders its dropdown.
  const control = adoptControl(ctx);
  if (!control) return false;

  control.value = optionValue;
  control.dispatchEvent(new ctx.window.Event("change", { bubbles: true }));
  return true;
}

/**
 * Confirms the translation actually happened. The provider sets the document
 * language when it applies a translation, so this is the only signal we accept
 * before the UI may claim "English is active".
 */
export async function waitForDocumentLanguage(
  input: TranslationRuntimeContext,
  language: DocumentLanguage,
): Promise<boolean> {
  const ctx = resolve(input);
  const applies = () => documentLanguageFrom(ctx.document.documentElement.lang) === language;
  if (applies()) return true;

  const settled = await pollUntil(ctx, ctx.languageTimeoutMs, () => (applies() ? true : null));
  return settled === true;
}

/** Clears the provider's remembered language pair. */
export function resetProviderPreference(input: TranslationRuntimeContext): void {
  const ctx = resolve(input);
  try {
    ctx.window.localStorage.removeItem(GT_PREFERENCE_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode); the in-page reset is enough.
  }
}

/**
 * Mirrors the visitor's choice into the provider's *own* preference key before
 * its script runs.
 *
 * Verified against the live widget in a browser trial: when
 * `__GT_TRANSLATE_LANGS` is already `{"srcLang":"id","tgtLang":"en"}` the
 * provider applies the translation itself while loading — no change event, no
 * `documentElement.lang` wait — which is exactly the "remembered language"
 * behaviour the provider documents. Priming it is a best-effort optimisation:
 * `translateDocument` still drives the control when the provider ignores it.
 *
 * The key is never treated as *authorisation* to load the script — see
 * `LANGUAGE_PREFERENCE_STORAGE_KEY` in `gtranslate.ts`.
 */
export function rememberProviderLanguage(
  input: TranslationRuntimeContext,
  language: TranslationLanguage,
): void {
  const ctx = resolve(input);
  if (language !== GT_TARGET_LANGUAGE) {
    resetProviderPreference(ctx);
    return;
  }

  try {
    ctx.window.localStorage.setItem(
      GT_PREFERENCE_STORAGE_KEY,
      JSON.stringify({ srcLang: GT_SOURCE_LANGUAGE, tgtLang: GT_TARGET_LANGUAGE }),
    );
  } catch {
    // The provider will just need its control driven explicitly.
  }
}

/**
 * The one command that puts the document into `language`, and the only place
 * that decides whether a translation happened.
 *
 * Order matters: the provider's preference is primed, then its script loads (it
 * may translate on its own), then the control is driven only if the document
 * still is not in the requested language. Success is still reported strictly
 * from `documentElement.lang` — never from "the script loaded" — so a visitor
 * can never be told the page is English when it is not.
 *
 * Returns false for every unproven outcome: script blocked, control never
 * rendered, language never switched.
 */
export async function translateDocument(
  input: TranslationRuntimeContext,
  language: TranslationLanguage,
): Promise<boolean> {
  const ctx = resolve(input);

  // The Indonesian original needs no provider at all.
  if (
    language === GT_SOURCE_LANGUAGE &&
    documentLanguageFrom(ctx.document.documentElement.lang) === GT_SOURCE_LANGUAGE
  ) {
    return true;
  }

  rememberProviderLanguage(ctx, language);

  try {
    await loadProviderScript(ctx);
  } catch {
    return false;
  }

  const control = await waitForProviderControl(ctx);
  if (!control) return false;

  // The provider may already be loading its own runtime (our preference
  // priming makes it start immediately). Driving the control before that
  // finishes throws inside dropdown.js, so wait — and if it never arrives,
  // leave the document alone rather than throwing.
  const providerReady = await waitForProviderRuntime(ctx);

  if (providerReady && documentLanguageFrom(ctx.document.documentElement.lang) !== language) {
    applyProviderLanguage(ctx, providerOptionFor(language));
  }

  return waitForDocumentLanguage(ctx, language);
}

/**
 * Reloads the document through the browser.
 *
 * Used for one case only: the visitor asked to go back to Indonesian and the
 * provider did not put the original text back. A half-translated page cannot be
 * repaired in place, and leaving it as-is would be dishonest.
 */
export function reloadDocument(input: TranslationRuntimeContext): void {
  resolve(input).window.location.reload();
}

/**
 * Re-reads the document language (initial read, every `pageshow`, and every
 * change of `<html lang>`) so the UI stays truthful.
 *
 * `<html lang>` is the provider's attribute, not ours: it is the one thing that
 * actually says whether the document is translated, and our whole state is
 * derived from it. It is watched for as long as this subscription is alive —
 * not just at mount and on back/forward restores — so a change made by the
 * provider at any time cannot leave the control claiming a language the
 * document is not in. Nothing polls; the observer fires on the attribute.
 */
export function subscribeToProviderState(
  input: TranslationRuntimeContext,
  listener: (language: DocumentLanguage) => void,
): () => void {
  const ctx = resolve(input);
  const report = () => listener(documentLanguageFrom(ctx.document.documentElement.lang));

  report();
  ctx.window.addEventListener("pageshow", report);

  const observer = new ctx.window.MutationObserver(report);
  observer.observe(ctx.document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  return () => {
    observer.disconnect();
    ctx.window.removeEventListener("pageshow", report);
  };
}

const NON_NAVIGATING_SCHEME = /^(?:mailto|tel|javascript|data|blob):/i;

/**
 * Decides whether a click must become a hard document navigation. Returns the
 * absolute URL to navigate to, or `null` to let the browser and the router do
 * what they normally do.
 *
 * Pure on purpose: the same rules are used by the installed listener and by the
 * keyboard path, because a keyboard-activated link dispatches the same click
 * event with its modifier flags set.
 */
export function shouldHardNavigate(
  event: MouseEvent,
  navigation: { origin: string; currentUrl: string },
): string | null {
  if (event.defaultPrevented) return null;
  if (event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;

  const target = event.target;
  if (!(target instanceof Element)) return null;

  const anchor = target.closest("a[href]");
  if (!anchor) return null;
  if (anchor.hasAttribute("download")) return null;

  const anchorTarget = anchor.getAttribute("target");
  if (anchorTarget && anchorTarget.toLowerCase() !== "_self") return null;

  const href = anchor.getAttribute("href")?.trim();
  if (!href || href.startsWith("#")) return null;
  if (NON_NAVIGATING_SCHEME.test(href)) return null;

  let resolved: URL;
  let current: URL;
  try {
    resolved = new URL(href, navigation.currentUrl);
    current = new URL(navigation.currentUrl);
  } catch {
    return null;
  }

  if (resolved.origin !== navigation.origin) return null;
  // Same document (hash-only change): the router's scroll handling is fine.
  if (resolved.pathname === current.pathname && resolved.search === current.search) return null;

  return resolved.href;
}

/**
 * Installs the hard-navigation guard. Call it while translation is active and
 * always tear it down on deactivate/unmount.
 */
export function installHardNavigationGuard(input: TranslationRuntimeContext): () => void {
  const ctx = resolve(input);
  const handler = (event: MouseEvent) => {
    const href = shouldHardNavigate(event, {
      origin: ctx.window.location.origin,
      currentUrl: ctx.window.location.href,
    });
    if (!href) return;

    event.preventDefault();
    ctx.navigate(href);
  };

  // Capture phase: the guard must win over Next's <Link> handlers, which run
  // during React's bubble-phase delegation.
  ctx.document.addEventListener("click", handler, true);
  return () => ctx.document.removeEventListener("click", handler, true);
}
