"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  GT_WRAPPER_CLASS,
  TRANSLATE_HOST_ELEMENT_ID,
  clearStoredLanguage,
  isTranslationEligiblePath,
  readStoredLanguage,
  storeLanguage,
  type TranslationLanguage,
} from "@/lib/gtranslate";
import {
  installHardNavigationGuard,
  reloadDocument,
  subscribeToProviderState,
  translateDocument,
  type TranslationRuntimeContext,
} from "@/lib/gtranslate-runtime";

/**
 * The public site's translation runtime — one instance per document, mounted by
 * the public shell (`components/public-chrome.tsx`), not by any single page.
 *
 * Why it lives in the shell:
 *  - The visible control (the sidebar's language select on the home page) is
 *    only one place a visitor can switch languages, but the *effect* is
 *    document-wide and must survive navigation. The provider's own preference
 *    key is primed whenever we load it, so a visitor who chose English keeps
 *    reading English: every later public page load resumes the translation
 *    without the visitor having to find the control again.
 *  - Nothing third-party is fetched until a language is chosen. `available` is
 *    false on `/preview/*`, `/cms/*`, `/api/*` and `/maintenance`, where the
 *    provider host is not even rendered and no control is offered — an
 *    unpublished draft's text must never reach the provider.
 *  - It owns the hard-navigation guard, so a translated document is torn down
 *    by a real document navigation instead of being mutated by the provider
 *    into the next route.
 */

export type PublicTranslationStatus = "idle" | "loading" | "active";

export type PublicTranslationValue = {
  /** `loading` while a language change is in flight; `active` only once proven. */
  status: PublicTranslationStatus;
  /**
   * What the visitor's control must show: the language being applied while a
   * change is in flight, otherwise the language the document is really in.
   */
  selection: TranslationLanguage;
  /** False where the provider may never run, so no control is offered at all. */
  available: boolean;
  selectLanguage: (language: TranslationLanguage) => void;
};

const PublicTranslationContext = createContext<PublicTranslationValue | null>(null);

/**
 * The runtime's state, or `null` where there is no runtime — i.e. outside the
 * public shell.
 *
 * Nullable on purpose: the only honest thing a language control can do without
 * a runtime is not render at all, and that is what `null` means. Nothing about
 * this feature works per-page.
 */
export function usePublicTranslation(): PublicTranslationValue | null {
  return useContext(PublicTranslationContext);
}

function runtimeContext(): TranslationRuntimeContext {
  return { document, window };
}

// The remembered choice is read once per document load: the original runtime
// had no cross-tab storage reaction, and reacting to one without re-running
// the resume attempt would strand the control on a permanent loading state.
function subscribeToLanguagePreference() {
  return () => {};
}

function rememberedLanguage() {
  return readStoredLanguage(window.localStorage);
}

function serverLanguage(): TranslationLanguage {
  return "id";
}

/**
 * The provider's DOM is confined to this element, which is rendered by the
 * shell so it exists before the provider script runs. It is deliberately not
 * marked `notranslate`: the provider's own control lives here and has to keep
 * working inside a translated document.
 */
function ProviderHost() {
  return (
    <div
      id={TRANSLATE_HOST_ELEMENT_ID}
      className="pn-translator__provider"
      aria-hidden="true"
      data-no-tts="true"
    >
      <div className={GT_WRAPPER_CLASS} />
    </div>
  );
}

export function PublicTranslationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const available = isTranslationEligiblePath(pathname);

  const [language, setLanguage] = useState<TranslationLanguage>("id");
  const [pending, setPending] = useState<TranslationLanguage | null>(null);
  const preference = useSyncExternalStore(subscribeToLanguagePreference, rememberedLanguage, serverLanguage);
  const [resume, setResume] = useState({ available, completed: false });
  let resumeCompleted = resume.completed;
  if (resume.available !== available) {
    setResume({ available, completed: false });
    resumeCompleted = false;
  }
  const pendingLanguage = pending ?? (available && preference === "en" && !resumeCompleted ? "en" : null);

  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const availableRef = useRef(available);
  useEffect(() => {
    availableRef.current = available;
  }, [available]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // The provider sets the document language when it applies a translation, so
  // this also covers a back/forward cache restore of an already translated page.
  useEffect(() => {
    return subscribeToProviderState(runtimeContext(), (detected) => {
      if (detected === "unknown") return;
      setLanguage(detected);
    });
  }, []);

  const apply = useCallback((next: TranslationLanguage) => {
    if (!availableRef.current) return;
    if (busyRef.current) return;
    busyRef.current = true;

    return translateDocument(runtimeContext(), next).catch(() => false).then((confirmed) => {
      busyRef.current = false;

    if (!mountedRef.current) return;
    setPending(null);
    setResume((current) => ({ ...current, completed: true }));

    if (confirmed) {
      setLanguage(next);
      return;
    }

    if (next === "id") {
      // A half-translated document cannot be repaired in place.
      reloadDocument(runtimeContext());
      return;
    }

    // English was not proven, so the document is still Indonesian — and the
    // control must say exactly that instead of the language that was asked for.
    setLanguage("id");
    });
  }, []);

  const selectLanguage = useCallback(
    (next: TranslationLanguage) => {
      if (!availableRef.current) return;
      if (busyRef.current) return;

      if (next === "en") storeLanguage(window.localStorage, "en");
      else clearStoredLanguage(window.localStorage);

      setPending(next);
      void apply(next);
    },
    [apply],
  );

  // Resume a remembered choice on every public page load. This is the whole
  // point of keeping the runtime in the shell: the visitor who lost the sidebar
  // on an inner page still reads the site in the language they chose. Exactly
  // one attempt per document, and only where the provider may run.
  useEffect(() => {
    // Gate on the same render-time snapshot the pending state derives from,
    // so the effect and the control can never disagree about the preference.
    if (!available || preference !== "en" || resumeCompleted) return;
    void apply("en");
  }, [available, apply, preference, resumeCompleted]);

  const status: PublicTranslationStatus = pendingLanguage ? "loading" : language === "en" ? "active" : "idle";

  useEffect(() => {
    if (status !== "active") return;
    return installHardNavigationGuard(runtimeContext());
  }, [status]);

  const value = useMemo<PublicTranslationValue>(
    () => ({ status, selection: pendingLanguage ?? language, available, selectLanguage }),
    [status, pendingLanguage, language, available, selectLanguage],
  );

  return (
    <PublicTranslationContext.Provider value={value}>
      {children}
      {available ? <ProviderHost /> : null}
    </PublicTranslationContext.Provider>
  );
}
